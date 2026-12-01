/**
 * Host half: the /disk-scan, /disk-op, /disk-tool commands and the read-only
 * disk_analyze tool. Deletion and move are reachable only through the panel's
 * user-confirmed command; the agent tool never mutates files.
 */
import { lstat, statfs } from 'node:fs/promises'
import path from 'node:path'
import { analyze, compactFor, parsePayload } from './analyzer.js'
import { inspectPath, renderInspection } from './inspect.js'
import { formatBytes, summaryLine } from './report.js'
import { readReport, updateReport } from './store.js'
import {
  assertSafeDestination, assertSafeTarget, clearRecycleBin, elevatedEmpty, elevatedRemove, elevatedTrash,
  empty, isAccessDenied, measureDirectory, move, remove, trash,
} from './ops.js'
import { findBusyProcesses, openTool, runPowerShellOperation } from './elevate.js'

export const inject = ['commands', 'tools', 'llm', 'agentDefaultModel']

const busy = new Set()

function errorResult(code, message, extra = {}) {
  return { ok: false, code, message, ...extra }
}

function parseOpPayload(rawInput) {
  const text = String(rawInput ?? '').trim()
  if (text === '') {
    const error = new Error('缺少操作参数')
    error.code = 'BAD_ARGS'
    throw error
  }
  let payload
  try {
    payload = JSON.parse(text)
  } catch {
    const error = new Error('操作参数不是合法 JSON')
    error.code = 'BAD_ARGS'
    throw error
  }
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    const error = new Error('操作参数必须是对象')
    error.code = 'BAD_ARGS'
    throw error
  }
  return payload
}

function sessionIdOf(agent) {
  return agent?.session?.header?.id
}

function cwdOf(agent) {
  return agent?.session?.header?.cwd
}

function isAbort(error, signal) {
  return (signal && signal.aborted) || (error && (error.name === 'AbortError' || error.code === 'ABORTED'))
}

async function withSessionLock(sessionId, operation) {
  if (typeof sessionId !== 'string' || sessionId === '') return operation()
  if (busy.has(sessionId)) {
    const error = new Error('该会话已有磁盘操作正在进行，请稍后再试')
    error.code = 'BUSY'
    throw error
  }
  busy.add(sessionId)
  try {
    return await operation()
  } finally {
    busy.delete(sessionId)
  }
}

async function refreshVolume(report) {
  try {
    const stats = await statfs(report.root)
    const blockSize = Number(stats.bsize)
    const totalBytes = Number(stats.blocks) * blockSize
    const freeBytes = Number(stats.bavail) * blockSize
    if (Number.isFinite(totalBytes) && Number.isFinite(freeBytes) && totalBytes > 0) {
      report.volume = { total_bytes: totalBytes, free_bytes: freeBytes }
    }
  } catch {
    // keep the previous volume facts
  }
}

async function findReportItem(cwd, sessionId, payload) {
  const report = await readReport(cwd, sessionId)
  if (report === null) {
    const error = new Error('找不到当前会话的磁盘报告，请先在面板里分析一次')
    error.code = 'REPORT_NOT_FOUND'
    throw error
  }
  const item = report.items.find(candidate => candidate.id === payload.itemId && candidate.removed === undefined)
  if (item === undefined) {
    const error = new Error('报告里找不到这一项，可能已被处理或报告已更新，请刷新后重试')
    error.code = 'ITEM_NOT_FOUND'
    throw error
  }
  return { report, item }
}

async function inUseFailure(target, item, op, signal) {
  const processes = await findBusyProcesses(target, { signal }).catch(() => [])
  if (!Array.isArray(processes) || processes.length === 0) return null
  const names = [...new Set(processes.map(process => String(process.name ?? '')).filter(Boolean))].slice(0, 4)
  return errorResult('IN_USE', `文件正被${names.length > 0 ? ` ${names.join('、')} ` : '其他进程'}占用；关闭占用进程后可以重试`, {
    op,
    path: item.path,
    itemId: item.id,
    processes,
  })
}

async function performOperation(agent, payload, signal) {
  const cwd = cwdOf(agent)
  const sessionId = sessionIdOf(agent)
  if (typeof cwd !== 'string' || cwd === '' || typeof sessionId !== 'string') {
    const error = new Error('当前会话没有工作目录，无法保存/更新报告')
    error.code = 'NO_WORKSPACE'
    throw error
  }
  const op = String(payload.op ?? '')
  if (!['trash', 'move', 'delete', 'empty', 'close-retry'].includes(op)) {
    const error = new Error('不支持的操作')
    error.code = 'BAD_OP'
    throw error
  }
  if (op === 'close-retry') {
    const retry = String(payload.retry ?? '')
    if (!['trash', 'delete', 'move', 'empty'].includes(retry)) {
      const error = new Error('不支持的重试操作')
      error.code = 'BAD_OP'
      throw error
    }
    const { report, item } = await findReportItem(cwd, sessionId, payload)
    if (!Array.isArray(item.allowed_ops) || !item.allowed_ops.includes(retry)) {
      const error = new Error(`该条目不允许「${retry}」操作`)
      error.code = 'OP_NOT_ALLOWED'
      throw error
    }
    const target = assertSafeTarget(item.path, report.root, cwd)
    const processes = await findBusyProcesses(target, { signal }).catch(() => [])
    if (processes.length > 0) {
      await runPowerShellOperation('stop', target, { elevate: true, signal })
    }
    return performOperation(agent, { ...payload, op: retry }, signal)
  }
  return withSessionLock(sessionId, async () => {
    const { report, item } = await findReportItem(cwd, sessionId, payload)
    if (!Array.isArray(item.allowed_ops) || !item.allowed_ops.includes(op)) {
      const error = new Error(`该条目不允许「${op}」操作`)
      error.code = 'OP_NOT_ALLOWED'
      throw error
    }
    const target = assertSafeTarget(item.path, report.root, cwd)
    const info = await lstatForOp(target)
    if (info.isSymbolicLink()) {
      const error = new Error('目标已变成符号链接，请重新分析')
      error.code = 'STALE_ITEM'
      throw error
    }
    const kind = info.isDirectory() ? 'dir' : 'file'
    if (item.kind !== kind) {
      const error = new Error('目标类型与报告不一致，请重新分析')
      error.code = 'STALE_ITEM'
      throw error
    }
    if (kind === 'file' && info.size !== item.bytes) {
      const error = new Error('文件大小已变化，请重新分析后再试')
      error.code = 'STALE_ITEM'
      throw error
    }

    if (op === 'move') {
      const rawTarget = typeof payload.target === 'string' ? payload.target.trim() : ''
      if (rawTarget === '') {
        const error = new Error('请选择移动目标目录')
        error.code = 'BAD_TARGET'
        throw error
      }
      const destDir = assertSafeDestination(path.isAbsolute(rawTarget) ? path.resolve(rawTarget) : path.resolve(cwd, rawTarget))
      let destInfo
      try {
        destInfo = await lstatForOp(destDir)
      } catch (error) {
        if (error && error.code === 'STALE_ITEM') {
          const badTarget = new Error('移动目标目录不存在或不可访问')
          badTarget.code = 'BAD_TARGET'
          throw badTarget
        }
        throw error
      }
      if (!destInfo.isDirectory()) {
        const error = new Error('移动目标不是目录')
        error.code = 'BAD_TARGET'
        throw error
      }
      try {
        const moved = await move(target, destDir, { signal, expectedBytes: item.bytes })
        await commitOperation(cwd, sessionId, item, op, moved.method, false, item.bytes)
        return { ok: true, op, path: item.path, bytes: item.bytes, freed_bytes: item.bytes, method: moved.method, elevated: false, message: `已移动到 ${moved.destination}` }
      } catch (error) {
        const blocked = await inUseFailure(target, item, op, signal)
        if (blocked) return blocked
        if (error && error.code === 'ELEVATION_REQUIRED') {
          return errorResult('ELEVATION_UNSUPPORTED', '移动需要管理员权限；请以管理员身份运行 DSH，或改用其他目标目录', { op, path: item.path })
        }
        throw error
      }
    }

    if (op === 'delete') {
      if (String(payload.confirm ?? '') !== '删除') {
        const error = new Error('永久删除需要确认串「删除」')
        error.code = 'CONFIRM_REQUIRED'
        throw error
      }
      try {
        if (payload.elevate === true) await elevatedRemove(target)
        else await remove(target)
      } catch (error) {
        const blocked = await inUseFailure(target, item, op, signal)
        if (blocked) return blocked
        if (isAccessDenied(error) && payload.elevate !== true) {
          return errorResult('ELEVATION_REQUIRED', '访问被拒绝，需要管理员权限', { op, path: item.path, itemId: item.id })
        }
        throw error
      }
      await commitOperation(cwd, sessionId, item, op, 'permanent', payload.elevate === true, item.bytes)
      return { ok: true, op, path: item.path, bytes: item.bytes, freed_bytes: item.bytes, method: 'permanent', elevated: payload.elevate === true, message: '已永久删除' }
    }

    if (op === 'empty') {
      let result
      try {
        if (payload.elevate === true) {
          const before = await measureDirectory(target)
          await elevatedEmpty(target)
          const remaining = await measureDirectory(target)
          result = { freedBytes: Math.max(0, before - remaining), remainingBytes: remaining, skipped: 0 }
        } else {
          result = await empty(target)
        }
      } catch (error) {
        const blocked = await inUseFailure(target, item, op, signal)
        if (blocked) return blocked
        if (isAccessDenied(error) && payload.elevate !== true) {
          return errorResult('ELEVATION_REQUIRED', '访问被拒绝，需要管理员权限', { op, path: item.path, itemId: item.id })
        }
        throw error
      }
      const remaining = Math.max(0, result.remainingBytes ?? 0)
      const freed = Math.max(0, result.freedBytes ?? 0)
      await commitOperation(cwd, sessionId, item, op, 'permanent', payload.elevate === true, freed, remaining)
      return { ok: true, op, path: item.path, bytes: item.bytes, freed_bytes: freed, remaining_bytes: remaining, skipped: result.skipped ?? 0, method: 'permanent', elevated: payload.elevate === true, message: remaining > 0 ? `已清空 ${formatBytes(freed)}，仍有 ${formatBytes(remaining)} 被占用` : ((result.skipped ?? 0) > 0 ? `已清空；跳过 ${result.skipped} 个占用中的文件` : '已清空临时文件') }
    }

    try {
      if (payload.elevate === true) await elevatedTrash(target)
      else await trash(target)
    } catch (error) {
      const blocked = await inUseFailure(target, item, op, signal)
      if (blocked) return blocked
      if (isAccessDenied(error) && payload.elevate !== true) {
        return errorResult('ELEVATION_REQUIRED', '访问被拒绝，需要管理员权限', { op, path: item.path, itemId: item.id })
      }
      throw error
    }
    await commitOperation(cwd, sessionId, item, op, 'recycle', payload.elevate === true, 0)
    return { ok: true, op, path: item.path, bytes: item.bytes, freed_bytes: 0, recycled_bytes: item.bytes, method: 'recycle', elevated: payload.elevate === true, message: '已移到回收站；清空回收站后才真正释放空间' }
  })
}

async function lstatForOp(target) {
  try {
    return await lstat(target)
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      const stale = new Error('目标已不存在，可能已被处理，请刷新报告')
      stale.code = 'STALE_ITEM'
      throw stale
    }
    throw error
  }
}

async function commitOperation(cwd, sessionId, item, op, method, elevated, bytes, remainingBytes) {
  await updateReport(cwd, sessionId, report => {
    const current = report.items.find(candidate => candidate.id === item.id)
    if (current === undefined) return
    const at = new Date().toISOString()
    const tierKey = `${item.tier}_bytes`
    const priorTierBytes = report.summary[tierKey] ?? 0
    if (op === 'empty' && typeof remainingBytes === 'number' && remainingBytes > 0) {
      current.bytes = remainingBytes
      report.summary[tierKey] = Math.max(0, priorTierBytes - Math.max(0, bytes))
    } else {
      current.removed = { op, at, method, elevated }
      report.summary[tierKey] = Math.max(0, priorTierBytes - item.bytes)
      report.summary.items = Math.max(0, (report.summary.items ?? 0) - 1)
    }
    report.summary.reclaim_now_bytes = report.summary.clean_bytes ?? 0
    report.summary.reclaim_after_confirm_bytes = (report.summary.clean_bytes ?? 0) + (report.summary.confirm_bytes ?? 0)
    if (op === 'trash') {
      report.summary.recycled_bytes = (report.summary.recycled_bytes ?? 0) + item.bytes
      report.operations.push({ op, path: item.path, bytes: item.bytes, at, method, elevated, ok: true })
    } else {
      report.summary.freed_bytes = (report.summary.freed_bytes ?? 0) + Math.max(0, bytes)
      report.operations.push({ op, path: item.path, bytes: Math.max(0, bytes), at, method, elevated, ok: true })
    }
    report.recommendations = (report.recommendations ?? []).filter((recommendation) => {
      const target = report.items.find(candidate => candidate.id === recommendation.id)
      return target === undefined || target.removed === undefined
    })
    return refreshVolume(report)
  })
}

function driveOf(root) {
  const parsed = path.parse(root ?? 'C:\\')
  return (parsed.root.match(/^[A-Za-z]:/) ?? ['C:'])[0].slice(0, 1).toUpperCase()
}

async function reportRootFor(agent) {
  const cwd = cwdOf(agent)
  const sessionId = sessionIdOf(agent)
  if (typeof cwd !== 'string' || typeof sessionId !== 'string') return 'C:\\'
  const report = await readReport(cwd, sessionId).catch(() => null)
  return report?.root ?? 'C:\\'
}

function toolText(value, lang) {
  const en = lang === 'en'
  const risk = r => en ? (r === 'low' ? 'low' : r === 'medium' ? 'medium' : 'high') : r
  const tier = t => en
    ? (t === 'clean' ? 'safe' : t === 'confirm' ? 'confirm' : 'leave alone')
    : (t === 'clean' ? '可清理' : t === 'confirm' ? '需确认' : '别乱动')
  const lines = []
  lines.push(en ? `Disk analysis: ${value.root}` : `磁盘分析：${value.root}`)
  lines.push(en
    ? `Total ${formatBytes(value.totals.bytes)}; safe ${formatBytes(value.summary.clean_bytes)}; confirm ${formatBytes(value.summary.confirm_bytes)}; leave alone ${formatBytes(value.summary.keep_bytes)}`
    : `总量 ${formatBytes(value.totals.bytes)}；可清理 ${formatBytes(value.summary.clean_bytes)}；需确认 ${formatBytes(value.summary.confirm_bytes)}；别乱动 ${formatBytes(value.summary.keep_bytes)}`)
  if (value.report_path) {
    lines.push(en
      ? `Full report: ${value.report_path} (the "Disk space" sidebar panel can operate on it)`
      : `完整报告：${value.report_path}（侧栏「磁盘空间」面板可直接操作）`)
  }
  const recommendations = value.recommendations ?? []
  if (recommendations.length > 0) {
    lines.push(en ? 'Do first:' : '建议先做：')
    recommendations.forEach((item, index) => {
      lines.push(`${index + 1}. ${formatBytes(item.bytes)}  ${item.path}  ${en ? 'risk' : '风险'} ${risk(item.risk)}`)
      lines.push(`   ${item.action}`)
    })
  }
  const topItems = value.top_items ?? []
  if (topItems.length > 0) {
    lines.push(en ? 'Top items:' : '主要条目：')
    for (const item of topItems) {
      lines.push(`- [${tier(item.tier)}] ${formatBytes(item.bytes)}  ${item.path}  ${en ? 'risk' : '风险'} ${risk(item.risk)}`)
      lines.push(en ? `  If deleted: ${item.consequence}` : `  删了会怎样：${item.consequence}`)
    }
  }
  lines.push(en
    ? 'This tool is read-only; deletion and move are user-only actions in the Disk space sidebar panel.'
    : '本工具只读；删除/移动请在侧栏「磁盘空间」面板里由用户确认执行。')
  return lines.join('\n')
}

function explainPrompt(target, item, inspectionText, lang) {
  const en = lang === 'en'
  const lines = []
  lines.push(en
    ? 'Read-only disk-panel item. Do not delete, move, or modify anything.'
    : '这是一个只读的磁盘面板条目。不要删除、移动或修改任何文件。')
  lines.push(`${en ? 'Path' : '路径'}：${target}`)
  if (item) {
    lines.push(`${en ? 'Panel size' : '面板大小'}：${formatBytes(item.bytes)}`)
    lines.push(`${en ? 'Panel category' : '面板分类'}：${item.category ?? ''} / ${item.tier ?? ''}`)
    const note = [item.why, item.consequence].filter(Boolean).join(' ')
    if (note) lines.push(`${en ? 'Panel note' : '面板说明'}：${note}`)
    const children = (item.children ?? []).slice(0, 3).map(child => `${child.path} (${formatBytes(child.bytes)})`)
    const files = (item.files ?? []).slice(0, 3).map(file => `${file.path} (${formatBytes(file.bytes)})`)
    if (children.length > 0) lines.push(`${en ? 'Largest subfolders' : '里面最大目录'}：${children.join('; ')}`)
    if (files.length > 0) lines.push(`${en ? 'Largest files' : '里面最大文件'}：${files.join('; ')}`)
  }
  lines.push('')
  lines.push(en ? 'Read-only inspection facts:' : '只读检查结果：')
  lines.push(inspectionText)
  lines.push('')
  lines.push(en
    ? 'Answer directly, without calling tools. Keep it to about 250 words and use 3 numbered points:'
    : '请直接回答，不需要调用工具。控制在 250 字左右，分 3 点：')
  lines.push(en ? '1) What application, game, or project is this most likely part of?' : '1) 这最可能是什么应用/游戏/项目，属于什么软件？')
  lines.push(en ? '2) What are these files used for (program, assets, cache, user data, logs)?' : '2) 这些文件分别是用来做什么的（程序本体、资源、缓存、用户数据、日志等）？')
  lines.push(en ? '3) What happens if it is deleted or moved, and what do you recommend?' : '3) 删除或移动它会有什么影响，建议怎么处理？')
  lines.push(en
    ? 'If you cannot determine it, state the evidence and uncertainty. Never claim to have deleted or moved anything.'
    : '如果无法确定，请说明依据和不确定性；不要声称已删除或移动任何东西。')
  return lines.join('\n')
}

export function apply(ctx) {
  ctx.commands.register({
    name: 'disk-scan',
    description: '扫描磁盘并生成三档清理报告（供右侧磁盘面板使用）',
    recordInput: false,
    input: { hint: '可选：目录路径，例如 D:\\' },
    async handler({ agent, rawInput, signal }) {
      try {
        const args = parsePayload(rawInput)
        const sessionId = sessionIdOf(agent)
        const result = await withSessionLock(sessionId, () => analyze(agent, args, signal))
        return { kind: 'success', text: summaryLine(result.report) }
      } catch (error) {
        if (isAbort(error, signal)) throw error
        return { kind: 'error', text: `${error?.code ? `[${error.code}] ` : ''}${error instanceof Error ? error.message : String(error)}` }
      }
    },
  })

  ctx.commands.register({
    name: 'disk-op',
    description: '执行磁盘面板确认过的回收站/移动/删除/清空操作',
    recordInput: false,
    async handler({ agent, rawInput, signal }) {
      try {
        const payload = parseOpPayload(rawInput)
        const result = await performOperation(agent, payload, signal)
        return { kind: 'success', text: JSON.stringify(result) }
      } catch (error) {
        if (isAbort(error, signal)) {
          return { kind: 'error', text: JSON.stringify(errorResult('ABORTED', '操作已取消')) }
        }
        return { kind: 'error', text: JSON.stringify(errorResult(error?.code ?? 'OP_FAILED', error instanceof Error ? error.message : String(error))) }
      }
    },
  })

  ctx.commands.register({
    name: 'disk-tool',
    description: '打开磁盘清理/回收站等系统工具（面板用）',
    recordInput: false,
    async handler({ agent, rawInput, signal }) {
      try {
        const payload = parseOpPayload(rawInput)
        const tool = String(payload.tool ?? '')
        if (!['cleanmgr', 'recycle-bin', 'empty-recycle-bin', 'system-protection', 'virtual-memory'].includes(tool)) {
          return { kind: 'error', text: JSON.stringify(errorResult('BAD_TOOL', '不支持的系统工具')) }
        }
        const root = await reportRootFor(agent)
        const drive = driveOf(root)
        if (tool === 'empty-recycle-bin') {
          if (String(payload.confirm ?? '') !== '清空') {
            return { kind: 'error', text: JSON.stringify(errorResult('CONFIRM_REQUIRED', '清空回收站需要确认串「清空」')) }
          }
          await clearRecycleBin(drive)
          const cwd = cwdOf(agent)
          const sessionId = sessionIdOf(agent)
          if (typeof cwd === 'string' && typeof sessionId === 'string') {
            await withSessionLock(sessionId, () => updateReport(cwd, sessionId, report => {
              const recycled = report.summary.recycled_bytes ?? 0
              report.summary.freed_bytes = (report.summary.freed_bytes ?? 0) + recycled
              report.summary.recycled_bytes = 0
              report.operations.push({ op: 'empty-bin', path: `${drive}:\\$Recycle.Bin`, bytes: recycled, at: new Date().toISOString(), method: 'recycle-bin', elevated: false, ok: true })
              return refreshVolume(report)
            })).catch(() => {})
          }
          return { kind: 'success', text: JSON.stringify({ ok: true, tool, message: '回收站已清空' }) }
        }
        openTool(tool, drive)
        return { kind: 'success', text: JSON.stringify({ ok: true, tool, message: '已打开系统工具' }) }
      } catch (error) {
        if (isAbort(error, signal)) {
          return { kind: 'error', text: JSON.stringify(errorResult('ABORTED', '操作已取消')) }
        }
        return { kind: 'error', text: JSON.stringify(errorResult(error?.code ?? 'TOOL_FAILED', error instanceof Error ? error.message : String(error))) }
      }
    },
  })

  ctx.commands.register({
    name: 'disk-explain',
    description: '让 AI 解读一个磁盘条目（只读深挖目录内容）',
    recordInput: false,
    async handler({ agent, rawInput, signal }) {
      try {
        const payload = parseOpPayload(rawInput)
        const cwd = cwdOf(agent)
        const sessionId = sessionIdOf(agent)
        let item
        if (typeof cwd === 'string' && typeof sessionId === 'string') {
          const report = await readReport(cwd, sessionId).catch(() => null)
          item = report?.items?.find(candidate => candidate.id === payload.itemId)
        }
        const target = item?.path ?? (typeof payload.path === 'string' ? payload.path.trim() : '')
        if (target === '') {
          return { kind: 'error', text: JSON.stringify(errorResult('ITEM_NOT_FOUND', '找不到要解读的条目，请刷新面板后重试')) }
        }
        const lang = payload.lang === 'en' ? 'en' : 'zh'
        const facts = await inspectPath(target, signal)
        const inspectionText = renderInspection(facts)
        const selection = ctx.agentDefaultModel.currentSelection()
        const system = lang === 'en'
          ? 'You are a read-only Windows disk-analysis assistant. Explain what a folder or file is likely part of, what its files are used for, and what deleting or moving it would affect. Be concise, concrete, and honest about uncertainty. Never claim to have deleted or moved anything, and never advise deletion without mentioning backup or a system tool when relevant.'
          : '你是只读的 Windows 磁盘分析助手。解释目录或文件最可能属于什么应用/游戏/项目、这些文件用来做什么、删除或移动会影响什么。要简洁、具体、对不确定的地方诚实说明依据。绝不声称已删除或移动任何东西；涉及重要数据时提醒先备份或用系统工具。'
        const options = {
          provider: selection.provider,
          model: selection.model,
          ...(selection.reasoningEffort === undefined ? {} : { reasoningEffort: selection.reasoningEffort }),
          system,
          messages: [{
            role: 'user',
            content: [{ type: 'text', text: explainPrompt(target, item, inspectionText, lang) }],
          }],
          maxTokens: 900,
          signal,
          ...(typeof sessionId === 'string' ? { sessionId } : {}),
        }
        let aiText = ''
        for await (const chunk of ctx.llm.stream(options)) {
          if (chunk.type === 'text-delta') {
            aiText += chunk.text
          } else if (chunk.type === 'block-end' && chunk.block?.type === 'text' && aiText === '') {
            aiText = chunk.block.text
          } else if (chunk.type === 'finish') {
            if (chunk.reason.kind === 'error' || chunk.reason.kind === 'aborted') {
              const failure = chunk.reason.failure
              const error = new Error(failure?.message ?? 'AI 解读失败')
              error.code = failure?.code ?? 'AI_FAILED'
              throw error
            }
          }
        }
        aiText = aiText.trim()
        if (aiText === '') {
          const error = new Error('AI 没有返回内容，请稍后重试')
          error.code = 'AI_EMPTY'
          throw error
        }
        const aiRecord = {
          text: aiText.slice(0, 12000),
          at: new Date().toISOString(),
          provider: selection.provider,
          model: selection.model,
        }
        if (typeof cwd === 'string' && typeof sessionId === 'string') {
          await updateReport(cwd, sessionId, report => {
            const current = report.items.find(candidate => candidate.id === item?.id || candidate.path === target)
            if (current) current.ai = aiRecord
          }).catch(() => {})
        }
        return {
          kind: 'success',
          text: JSON.stringify({
            ok: true,
            text: aiRecord.text,
            message: lang === 'en' ? 'AI explanation ready.' : 'AI 解读已生成。',
          }),
        }
      } catch (error) {
        return { kind: 'error', text: JSON.stringify(errorResult(error?.code ?? 'EXPLAIN_FAILED', error instanceof Error ? error.message : String(error))) }
      }
    },
  })

  ctx.tools.register({
    name: 'disk_inspect',
    description: 'Read-only deep inspection of one disk file or folder: top-level entries, largest files, extensions, marker files (package.json, *.uproject, *.acf, *.sln, README, app.asar), executable names and application signals. Use it to explain what a folder contains and which application or game it belongs to. It never writes, deletes, or moves.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['path'],
      properties: {
        path: { type: 'string', description: 'Absolute local file or folder path to inspect.' },
      },
    },
    output: {
      schema: { type: 'object', properties: {}, additionalProperties: true },
      render(_args, value) {
        return [{ type: 'text', text: renderInspection(value) }]
      },
    },
    timeoutMs: 60000,
    async execute(args, exec) {
      return inspectPath(args?.path, exec.signal)
    },
  })

  ctx.tools.register({
    name: 'disk_analyze',
    description: 'Read-only disk space analysis. Scans a disk or folder, classifies usage into safe to clean / needs confirmation / leave alone, and writes a report for the Disk space sidebar panel. It never deletes or moves files; deletion and move are user-only actions in the panel.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        root: { type: 'string', description: 'Absolute disk or folder path. Omit to scan the drive that holds the user profile.' },
        lang: { type: 'string', enum: ['zh', 'en'], description: 'Language for the report text. Defaults to zh.' },
      },
    },
    output: {
      schema: { type: 'object', properties: {}, additionalProperties: true },
      render(args, value) {
        return [{ type: 'text', text: toolText(value, args?.lang) }]
      },
    },
    timeoutMs: 180000,
    async execute(args, exec) {
      const sessionId = sessionIdOf(exec.agent)
      const result = await withSessionLock(sessionId, () => analyze(exec.agent, args ?? {}, exec.signal))
      return compactFor(result)
    },
  })
}
