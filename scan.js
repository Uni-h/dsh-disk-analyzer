/**
 * Read-only disk usage scanner.
 *
 * Adapted from the workspace disk-analysis skill's scan.mjs: it never writes,
 * deletes, or follows links. It additionally honors an AbortSignal and returns
 * the complete directory size map so the classifier can apply path rules.
 */
import { opendir, lstat, statfs } from 'node:fs/promises'
import path from 'node:path'

function check(signal) {
  if (signal === undefined || signal === null) return
  if (signal.aborted) {
    const reason = signal.reason
    throw reason instanceof Error ? reason : new Error('scan aborted')
  }
}

function relDepth(root, p) {
  const rel = path.relative(root, p)
  if (rel === '') return 0
  return rel.split(/[\\/]/).filter(Boolean).length
}

export function defaultRoot() {
  // Windows: the drive that holds the user profile (usually C:\). POSIX: home.
  if (process.platform === 'win32') {
    const parsed = path.parse(process.env.USERPROFILE ?? path.parse(process.cwd()).root)
    return parsed.root
  }
  return process.env.HOME ?? process.cwd()
}

export function resolveRoot(input) {
  if (typeof input !== 'string' || input.trim() === '') return defaultRoot()
  const raw = input.trim().replace(/^"|"$/g, '')
  if (/^\\\\/.test(raw) || /^\/\//.test(raw)) {
    const error = new Error('不支持扫描网络路径（UNC），请选择本地磁盘或目录')
    error.code = 'UNC_UNSUPPORTED'
    throw error
  }
  return path.resolve(raw)
}

/**
 * Scan one root directory tree.
 * @param {string} root - absolute root path.
 * @param {{minFileBytes?: number, workers?: number, maxFiles?: number}} options
 * @param {AbortSignal | undefined} signal
 */
export async function scan(root, options = {}, signal) {
  const minFileBytes = options.minFileBytes ?? 500 * 1024 ** 2
  const workers = Math.max(1, Math.min(32, options.workers ?? 12))
  const maxFiles = Math.max(10, options.maxFiles ?? 200)

  const dirSet = new Set([root])
  const sizes = new Map() // dir -> own file bytes, then rolled up
  const bigFiles = []
  const errors = new Map()
  let fileCount = 0
  let linkCount = 0
  let errorCount = 0

  const started = process.hrtime.bigint()

  function recordError(error) {
    errorCount += 1
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'UNKNOWN'
    errors.set(code, (errors.get(code) ?? 0) + 1)
  }

  async function lstatChunk(dir, names, out) {
    for (let i = 0; i < names.length; i += 64) {
      check(signal)
      const slice = names.slice(i, i + 64)
      const stats = await Promise.all(slice.map(async (name) => {
        const full = path.join(dir, name)
        try {
          return { full, st: await lstat(full) }
        } catch (error) {
          recordError(error)
          return null
        }
      }))
      for (const item of stats) if (item) out.push(item)
    }
  }

  async function scanDir(dir) {
    check(signal)
    let dh
    try {
      dh = await opendir(dir)
    } catch (error) {
      recordError(error)
      sizes.set(dir, 0)
      return
    }
    const files = []
    const subdirs = []
    try {
      for await (const entry of dh) {
        check(signal)
        if (entry.isSymbolicLink()) {
          linkCount += 1
          continue
        }
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          subdirs.push(full)
          dirSet.add(full)
        } else if (entry.isFile()) {
          files.push(entry.name)
        }
      }
    } catch (error) {
      recordError(error)
    }
    for (const d of subdirs) queue.push(d)

    const resolved = []
    await lstatChunk(dir, files, resolved)
    let own = 0
    for (const { full, st } of resolved) {
      if (st.isSymbolicLink()) {
        linkCount += 1
        continue
      }
      own += st.size
      fileCount += 1
      if (st.size >= minFileBytes) bigFiles.push({ path: full, size: st.size, mtime: st.mtimeMs })
    }
    sizes.set(dir, own)
  }

  const queue = [root]
  let active = 0

  async function worker() {
    for (;;) {
      check(signal)
      const dir = queue.shift()
      if (dir === undefined) {
        if (active === 0) return
        await new Promise(resolve => setTimeout(resolve, 5))
        continue
      }
      active += 1
      try {
        await scanDir(dir)
      } finally {
        active -= 1
      }
    }
  }

  await Promise.all(Array.from({ length: workers }, () => worker()))
  check(signal)

  // Roll sizes up: deeper paths first, so every child is complete before its parent.
  const dirs = [...dirSet]
  for (const d of dirs) if (!sizes.has(d)) sizes.set(d, 0)
  dirs.sort((a, b) => relDepth(root, b) - relDepth(root, a))
  for (const d of dirs) {
    if (d === root) continue
    const parent = path.dirname(d)
    sizes.set(parent, (sizes.get(parent) ?? 0) + (sizes.get(d) ?? 0))
  }

  const elapsedSeconds = Number(process.hrtime.bigint() - started) / 1e9
  bigFiles.sort((a, b) => b.size - a.size)
  const largestFiles = bigFiles.slice(0, maxFiles)

  let volume = null
  try {
    const stats = await statfs(root)
    const blockSize = Number(stats.bsize)
    const totalBytes = Number(stats.blocks) * blockSize
    const freeBytes = Number(stats.bavail) * blockSize
    if (Number.isFinite(totalBytes) && Number.isFinite(freeBytes) && totalBytes > 0) {
      volume = { total_bytes: totalBytes, free_bytes: freeBytes }
    }
  } catch {
    volume = null
  }

  return {
    root,
    scannedAt: new Date().toISOString(),
    elapsedSeconds: Number(elapsedSeconds.toFixed(2)),
    totals: {
      bytes: sizes.get(root) ?? 0,
      files: fileCount,
      dirs: dirs.length,
      skipped_links: linkCount,
      errors: errorCount,
    },
    dirs: sizes,
    largestFiles,
    errorCodes: Object.fromEntries(errors),
    volume,
  }
}
