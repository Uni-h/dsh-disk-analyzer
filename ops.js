/**
 * File operations with explicit safety checks. The command layer validates the
 * item against the current report first; these helpers add path-level guards,
 * cancellable recursion, and the cross-volume move that keeps the source when
 * an interrupted copy cannot finish.
 */
import { createReadStream, createWriteStream } from 'node:fs'
import { chmod, lstat, mkdir, opendir, rename, rmdir, stat, statfs, unlink, utimes } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { runPowerShellOperation } from './elevate.js'

function check(signal) {
  if (signal === undefined || signal === null) return
  if (!signal.aborted) return
  const error = signal.reason instanceof Error ? signal.reason : new Error('操作已取消')
  if (!error.code) error.code = 'ABORTED'
  throw error
}

function norm(p) {
  return p.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase()
}

export function isWithin(root, target) {
  const a = norm(root)
  const b = norm(target)
  if (b === a) return true
  return b.startsWith(a.endsWith('\\') ? a : a + '\\')
}

function isBareDriveRoot(p) {
  return /^[a-z]:\\?$/i.test(p)
}

export function isAccessDenied(error) {
  if (!error) return false
  const code = String(error.code ?? '')
  if (code === 'EACCES' || code === 'EPERM') return true
  return /access is denied|拒绝访问|unauthorized/i.test(String(error.message ?? ''))
}

export function toOpError(error, fallback = 'OP_FAILED') {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    if (isAccessDenied(error)) {
      const elevated = new Error('访问被拒绝，需要管理员权限')
      elevated.code = 'ELEVATION_REQUIRED'
      return elevated
    }
    return error
  }
  const wrapped = new Error(error instanceof Error ? error.message : String(error))
  wrapped.code = fallback
  return wrapped
}

/**
 * Reject targets that must never be moved or deleted even if a report somehow
 * lists them.
 */
export function assertSafeTarget(target, root, cwd) {
  const resolved = path.resolve(target)
  if (isBareDriveRoot(resolved)) {
    const error = new Error('拒绝直接操作磁盘根目录')
    error.code = 'UNSAFE_TARGET'
    throw error
  }
  if (!isWithin(root, resolved)) {
    const error = new Error('目标不在本次扫描的根目录内')
    error.code = 'OUTSIDE_ROOT'
    throw error
  }
  if (cwd !== undefined && (norm(resolved) === norm(cwd) || isWithin(resolved, path.resolve(cwd)))) {
    const error = new Error('拒绝操作当前工作区或其父目录')
    error.code = 'UNSAFE_TARGET'
    throw error
  }
  const n = norm(resolved)
  const base = path.basename(resolved).toLowerCase()
  if (['pagefile.sys', 'hiberfil.sys', 'swapfile.sys'].includes(base)) {
    const error = new Error('系统页面/休眠文件不能直接删除，请用系统设置')
    error.code = 'SYSTEM_FILE'
    throw error
  }
  if (/(^|\\)windows($|\\)/.test(n) || /(^|\\)winsxs($|\\)/.test(n)) {
    const error = new Error('Windows 系统目录不能直接操作，请用磁盘清理或 DISM')
    error.code = 'UNSAFE_TARGET'
    throw error
  }
  if (n === 'c:\\program files' || n === 'c:\\program files (x86)' || n === 'c:\\programdata' || n === 'c:\\users') {
    const error = new Error('系统/程序目录不能整体删除，请按应用处理')
    error.code = 'UNSAFE_TARGET'
    throw error
  }
  if (/^[a-z]:\\users\\[^\\]+$/.test(n)) {
    const error = new Error('不能整体删除用户目录')
    error.code = 'UNSAFE_TARGET'
    throw error
  }
  if (/(^|\\)system volume information($|\\)/.test(n) || /(^|\\)\$recycle\.bin($|\\)/.test(n)) {
    const error = new Error('系统还原/回收站内部路径不能直接操作')
    error.code = 'UNSAFE_TARGET'
    throw error
  }
  if (norm(resolved) === norm(root)) {
    const error = new Error('不能操作扫描根目录本身')
    error.code = 'UNSAFE_TARGET'
    throw error
  }
  return resolved
}

async function lstatTarget(target) {
  const info = await lstat(target)
  if (info.isSymbolicLink()) {
    const error = new Error('目标是符号链接/连接点，拒绝操作')
    error.code = 'SYMLINK_TARGET'
    throw error
  }
  return info
}

async function removeTree(target, signal) {
  check(signal)
  const info = await lstat(target)
  if (info.isSymbolicLink()) {
    try {
      await unlink(target)
    } catch {
      await rmdir(target)
    }
    return
  }
  if (info.isDirectory()) {
    const dh = await opendir(target)
    const names = []
    for await (const entry of dh) names.push(entry.name)
    for (const name of names) {
      check(signal)
      await removeTree(path.join(target, name), signal)
    }
    await rmdir(target)
    return
  }
  await unlink(target)
}

async function measureTree(target, signal) {
  check(signal)
  let info
  try {
    info = await lstat(target)
  } catch {
    return 0
  }
  if (info.isSymbolicLink()) return 0
  if (info.isDirectory()) {
    let total = 0
    let dh
    try {
      dh = await opendir(target)
    } catch {
      return 0
    }
    for await (const entry of dh) {
      check(signal)
      total += await measureTree(path.join(target, entry.name), signal)
    }
    return total
  }
  return info.size
}

async function copyTree(source, destination, signal) {
  check(signal)
  const info = await lstat(source)
  if (info.isSymbolicLink()) {
    const error = new Error('源目录包含符号链接/连接点，暂不支持移动；请手动处理')
    error.code = 'SYMLINK_IN_TREE'
    throw error
  }
  if (info.isDirectory()) {
    await mkdir(destination, { recursive: true })
    const dh = await opendir(source)
    for await (const entry of dh) {
      check(signal)
      await copyTree(path.join(source, entry.name), path.join(destination, entry.name), signal)
    }
    return
  }
  await mkdir(path.dirname(destination), { recursive: true })
  await pipeline(createReadStream(source), createWriteStream(destination), { signal })
  try {
    await utimes(destination, info.atime, info.mtime)
    await chmod(destination, info.mode)
  } catch {
    // Timestamp/mode preservation is best effort.
  }
}

/**
 * Reject destinations that would put user data inside system/application
 * directories. The destination itself is created by the user, so this is a
 * guardrail, not a root-containment rule.
 */
export function assertSafeDestination(target) {
  const n = norm(path.resolve(target))
  if (/(^|\\)windows($|\\)/.test(n) || /(^|\\)winsxs($|\\)/.test(n)) {
    const error = new Error('不能把内容移动到 Windows 系统目录')
    error.code = 'UNSAFE_DESTINATION'
    throw error
  }
  if (n === 'c:\\program files' || n.startsWith('c:\\program files\\')
    || n === 'c:\\program files (x86)' || n.startsWith('c:\\program files (x86)\\')
    || n === 'c:\\programdata' || n.startsWith('c:\\programdata\\')) {
    const error = new Error('不能把内容移动到程序/公共数据目录')
    error.code = 'UNSAFE_DESTINATION'
    throw error
  }
  if (n === 'c:\\users' || /^c:\\users\\[^\\]+$/.test(n)) {
    const error = new Error('不能把内容移动到用户目录根；请选择具体子目录')
    error.code = 'UNSAFE_DESTINATION'
    throw error
  }
  if (n === 'c:\\$recycle.bin' || n.startsWith('c:\\$recycle.bin\\') || /(^|\\)system volume information($|\\)/.test(n)) {
    const error = new Error('不能把内容移动到系统保护/回收站目录')
    error.code = 'UNSAFE_DESTINATION'
    throw error
  }
  return path.resolve(target)
}

export async function trash(target, { signal } = {}) {
  return runPowerShellOperation('trash', target, { signal })
}

export async function elevatedTrash(target) {
  return runPowerShellOperation('trash', target, { elevate: true })
}

export async function remove(target, { signal } = {}) {
  await lstatTarget(target)
  await removeTree(target, signal)
  return { ok: true }
}

export async function elevatedRemove(target) {
  return runPowerShellOperation('remove', target, { elevate: true })
}

export async function empty(target, { signal } = {}) {
  const before = await measureTree(target, signal)
  let dh
  try {
    dh = await opendir(target)
  } catch (error) {
    throw toOpError(error)
  }
  const names = []
  for await (const entry of dh) names.push(entry.name)
  let skipped = 0
  let lastError
  for (const name of names) {
    check(signal)
    try {
      await removeTree(path.join(target, name), signal)
    } catch (error) {
      if (error && error.code === 'ABORTED') throw error
      skipped += 1
      lastError = error
    }
  }
  const remainingBytes = await measureTree(target, signal)
  const freedBytes = Math.max(0, before - remainingBytes)
  return { ok: true, beforeBytes: before, remainingBytes, freedBytes, skipped, lastError: lastError ? lastError.message : undefined }
}

export async function elevatedEmpty(target) {
  return runPowerShellOperation('empty', target, { elevate: true })
}

export async function measureDirectory(target, { signal } = {}) {
  return measureTree(target, signal)
}

export async function move(source, targetDir, { signal, expectedBytes = 0 } = {}) {
  const info = await lstatTarget(source)
  const dest = path.join(targetDir, path.basename(source))
  if (isWithin(source, dest)) {
    const error = new Error('不能把目录移动到它自己里面')
    error.code = 'DEST_INSIDE_SOURCE'
    throw error
  }
  try {
    const existing = await lstat(dest)
    if (existing) {
      const error = new Error(`目标位置已存在同名项：${dest}`)
      error.code = 'DEST_EXISTS'
      throw error
    }
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      // expected: destination does not exist
    } else if (error && error.code === 'DEST_EXISTS') {
      throw error
    } else {
      throw toOpError(error)
    }
  }

  try {
    await rename(source, dest)
    return { ok: true, method: 'rename', destination: dest }
  } catch (error) {
    if (!error || error.code !== 'EXDEV') throw toOpError(error)
  }

  const stats = await statfs(targetDir)
  const free = Number(stats.bavail) * Number(stats.bsize)
  if (Number.isFinite(free) && expectedBytes > 0 && free < expectedBytes * 1.05) {
    const error = new Error('目标磁盘可用空间不足，无法完成跨盘移动')
    error.code = 'NOT_ENOUGH_SPACE'
    throw error
  }

  const partial = `${dest}.dsh-partial-${randomUUID().slice(0, 8)}`
  try {
    await copyTree(source, partial, signal)
    check(signal)
    await rename(partial, dest)
  } catch (error) {
    await rmPartial(partial)
    throw toOpError(error)
  }
  try {
    // Once the copy is complete, finish the source removal even if the caller
    // cancelled: stopping halfway would leave a partially deleted source tree.
    await removeTree(source, undefined)
  } catch (error) {
    const wrapped = new Error(`已复制到 ${dest}，但源目录未能完全删除：${error instanceof Error ? error.message : String(error)}`)
    wrapped.code = 'SOURCE_REMOVE_FAILED'
    wrapped.destination = dest
    throw wrapped
  }
  return { ok: true, method: 'copy', destination: dest }
}

async function rmPartial(partial) {
  try {
    await removeTree(partial, undefined)
  } catch {
    // Best effort cleanup.
  }
}

export async function clearRecycleBin(drive, { signal } = {}) {
  return runPowerShellOperation('empty-bin', '', { drive, signal })
}

export { runPowerShellOperation }
