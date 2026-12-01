/**
 * One analysis operation shared by the sidebar command, the agent tool, and
 * the operation command's report loader.
 */
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { classify } from './classify.js'
import { buildReport, compactValue, renderMarkdown } from './report.js'
import { resolveRoot, scan } from './scan.js'
import { reportRelativePath, writeReport } from './store.js'

export function parseLang(value) {
  return value === 'en' ? 'en' : 'zh'
}

export function parsePayload(rawInput) {
  const text = String(rawInput ?? '').trim()
  if (text.startsWith('{')) {
    try {
      return JSON.parse(text)
    } catch {
      // fall through to a plain path
    }
  }
  return text === '' ? {} : { root: text }
}

export function parseRootArg(value, cwd) {
  if (typeof value !== 'string' || value.trim() === '') return resolveRoot('')
  const raw = value.trim().replace(/^"|"$/g, '')
  if (/^\\\\/.test(raw) || /^\/\//.test(raw)) {
    const error = new Error('不支持扫描网络路径（UNC），请选择本地磁盘或目录')
    error.code = 'UNC_UNSUPPORTED'
    throw error
  }
  return path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(cwd ?? process.cwd(), raw)
}

export async function analyze(agent, args, signal) {
  const session = agent?.session
  const cwd = session?.header?.cwd
  const sessionId = session?.header?.id
  const lang = parseLang(args?.lang)
  const root = parseRootArg(args?.root, cwd)

  let info
  try {
    info = await stat(root)
  } catch (error) {
    const failure = new Error(`目录不存在或无法访问：${root}`)
    failure.code = 'ROOT_NOT_FOUND'
    failure.cause = error
    throw failure
  }
  if (!info.isDirectory()) {
    const error = new Error(`不是目录：${root}`)
    error.code = 'ROOT_NOT_DIR'
    throw error
  }

  const scanResult = await scan(root, {
    minFileBytes: 100 * 1024 ** 2,
    maxFiles: 400,
  }, signal)

  const classified = classify(scanResult, { lang })
  const report = buildReport(scanResult, classified, { lang, maxItems: 120 })

  let reportPath = null
  if (typeof cwd === 'string' && cwd !== '' && typeof sessionId === 'string') {
    await writeReport(cwd, sessionId, report)
    reportPath = reportRelativePath(sessionId)
  }

  return { report, reportPath, lang, sessionId, cwd }
}

export function markdownFor(result) {
  return renderMarkdown(result.report)
}

export function compactFor(result) {
  return compactValue(result.report, result.reportPath)
}
