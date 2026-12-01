/**
 * Per-session report file storage: disk-reports/disk-<sessionId>.json under the
 * session workspace root. Writes are atomic (temp file + rename).
 */
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

export const REPORT_DIR = 'disk-reports'

export function reportRelativePath(sessionId) {
  return `${REPORT_DIR}/disk-${sessionId}.json`
}

export function reportAbsolutePath(cwd, sessionId) {
  return path.join(cwd, REPORT_DIR, `disk-${sessionId}.json`)
}

export async function writeReport(cwd, sessionId, report) {
  const dir = path.join(cwd, REPORT_DIR)
  await mkdir(dir, { recursive: true })
  const target = reportAbsolutePath(cwd, sessionId)
  const temp = path.join(dir, `.disk-${sessionId}.${randomUUID()}.tmp`)
  try {
    await writeFile(temp, JSON.stringify(report), 'utf8')
    await rename(temp, target)
  } catch (error) {
    await rm(temp, { force: true }).catch(() => {})
    throw error
  }
  return target
}

export async function readReport(cwd, sessionId) {
  try {
    const text = await readFile(reportAbsolutePath(cwd, sessionId), 'utf8')
    return JSON.parse(text)
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return null
    throw error
  }
}

export async function updateReport(cwd, sessionId, mutate) {
  const report = await readReport(cwd, sessionId)
  if (report === null) {
    const error = new Error('找不到当前会话的磁盘报告，请先在面板里分析一次')
    error.code = 'REPORT_NOT_FOUND'
    throw error
  }
  await mutate(report)
  report.updated_at = new Date().toISOString()
  await writeReport(cwd, sessionId, report)
  return report
}
