/**
 * Assemble the persisted report object and its model-facing Markdown.
 */
import path from 'node:path'

const META_MAX_BYTES = 192 * 1024

function norm(p) {
  return p.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase()
}

function insideKey(parentKey, childKey) {
  if (parentKey === childKey) return false
  return childKey.startsWith(parentKey.endsWith('\\') ? parentKey : parentKey + '\\')
}

export function formatBytes(bytes) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = Number(bytes) || 0
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  const digits = index === 0 || value >= 100 ? 0 : 1
  return `${value.toFixed(digits)} ${units[index]}`
}

export function recomputeTiers(report) {
  const active = report.items.filter(item => item.removed === undefined)
  const tiers = { clean: 0, confirm: 0, keep: 0 }
  for (const item of active) {
    if (tiers[item.tier] === undefined) continue
    tiers[item.tier] += item.bytes
  }
  report.summary.clean_bytes = tiers.clean
  report.summary.confirm_bytes = tiers.confirm
  report.summary.keep_bytes = tiers.keep
  report.summary.reclaim_now_bytes = tiers.clean
  report.summary.reclaim_after_confirm_bytes = tiers.clean + tiers.confirm
  report.summary.items = active.length
  return report
}

/**
 * @param {object} scanResult
 * @param {ReturnType<import('./classify.js').classify>} classified
 * @param {{lang: 'zh'|'en', maxItems?: number}} options
 */
export function buildReport(scanResult, classified, options) {
  const lang = options.lang === 'en' ? 'en' : 'zh'
  const maxItems = options.maxItems ?? 120

  const topDirs = [...scanResult.dirs.entries()]
    .filter(([dir]) => dir !== scanResult.root)
    .map(([dir, bytes]) => ({
      path: dir,
      bytes,
      depth: path.relative(scanResult.root, dir).split(/[\\/]/).filter(Boolean).length,
    }))
    .filter(entry => entry.depth === 1)
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 8)
    .map(entry => ({
      path: entry.path,
      bytes: entry.bytes,
      share: scanResult.totals.bytes > 0 ? entry.bytes / scanResult.totals.bytes : 0,
    }))

  const itemByPath = new Map(classified.items.map(item => [item.path.toLowerCase(), item]))
  const topFiles = scanResult.largestFiles.slice(0, 10).map(file => ({
    path: file.path,
    bytes: file.size,
    tier: itemByPath.get(file.path.toLowerCase())?.tier ?? 'confirm',
  }))

  const sorted = [...classified.items].sort((a, b) => b.bytes - a.bytes)
  const kept = sorted.slice(0, maxItems)

  // Show what is actually inside each directory item: its largest immediate
  // children and the largest files (>=100 MB) found under it.
  const childIndex = new Map()
  for (const [dir, bytes] of scanResult.dirs) {
    if (dir === scanResult.root) continue
    const parent = path.dirname(dir)
    const list = childIndex.get(parent) ?? []
    list.push({ path: dir, bytes })
    childIndex.set(parent, list)
  }
  for (const item of kept) {
    if (item.kind !== 'dir') continue
    const children = (childIndex.get(item.path) ?? [])
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 5)
    const key = norm(item.path)
    const files = scanResult.largestFiles
      .filter(file => insideKey(key, norm(file.path)))
      .sort((a, b) => b.size - a.size)
      .slice(0, 5)
      .map(file => ({ path: file.path, bytes: file.size }))
    if (children.length > 0) item.children = children
    if (files.length > 0) item.files = files
  }

  const report = {
    v: 1,
    root: scanResult.root,
    scanned_at: scanResult.scannedAt,
    updated_at: scanResult.scannedAt,
    elapsed_seconds: scanResult.elapsedSeconds,
    lang,
    totals: scanResult.totals,
    volume: scanResult.volume,
    summary: {
      clean_bytes: classified.tiers.clean,
      confirm_bytes: classified.tiers.confirm,
      keep_bytes: classified.tiers.keep,
      unclassified_bytes: classified.unclassified,
      reclaim_now_bytes: classified.tiers.clean,
      reclaim_after_confirm_bytes: classified.tiers.clean + classified.tiers.confirm,
      freed_bytes: 0,
      recycled_bytes: 0,
      truncated: kept.length < sorted.length,
      dropped_items: Math.max(0, sorted.length - kept.length),
      items: kept.length,
    },
    items: kept,
    operations: [],
    containers: (classified.containers ?? [])
      .filter(container => container.bytes >= 1024 ** 3)
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 8),
    recommendations: classified.recommendations,
    top_dirs: topDirs,
    top_files: topFiles,
    advice: classified.advice,
    error_codes: scanResult.errorCodes,
    rules_version: 1,
  }

  while (kept.length > 1 && Buffer.byteLength(JSON.stringify({ ...report, items: kept }), 'utf8') > META_MAX_BYTES) {
    kept.pop()
  }
  report.items = kept
  report.summary.truncated = kept.length < sorted.length
  report.summary.dropped_items = Math.max(0, sorted.length - kept.length)
  report.summary.items = kept.length
  return report
}

export function summaryLine(report) {
  const lang = report.lang
  if (lang === 'en') {
    return `Disk analysis finished: ${formatBytes(report.totals.bytes)} scanned, ${formatBytes(report.summary.reclaim_now_bytes)} safe to clean, ${formatBytes(report.summary.confirm_bytes)} needs confirmation, ${formatBytes(report.summary.keep_bytes)} leave alone.`
  }
  return `磁盘分析完成：扫描 ${formatBytes(report.totals.bytes)}，可清理 ${formatBytes(report.summary.reclaim_now_bytes)}，需确认 ${formatBytes(report.summary.confirm_bytes)}，别乱动 ${formatBytes(report.summary.keep_bytes)}。`
}

function dateText(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso ?? '')
  const pad = value => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export function renderMarkdown(report) {
  const lang = report.lang
  const zh = lang !== 'en'
  const lines = []
  lines.push(zh ? `磁盘分析：${report.root}` : `Disk analysis: ${report.root}`)
  lines.push(zh
    ? `扫描时间：${dateText(report.scanned_at)}，用时 ${report.elapsed_seconds}s，${report.totals.files.toLocaleString()} 个文件，${report.totals.errors} 个目录无法读取`
    : `Scanned: ${dateText(report.scanned_at)}, ${report.elapsed_seconds}s, ${report.totals.files.toLocaleString()} files, ${report.totals.errors} unreadable directories`)
  lines.push(zh
    ? `总量 ${formatBytes(report.totals.bytes)}；可用 ${report.volume ? formatBytes(report.volume.free_bytes) : '未知'}`
    : `Total ${formatBytes(report.totals.bytes)}; free ${report.volume ? formatBytes(report.volume.free_bytes) : 'unknown'}`)
  lines.push(zh
    ? `可清理 ${formatBytes(report.summary.clean_bytes)}；需确认 ${formatBytes(report.summary.confirm_bytes)}；别乱动 ${formatBytes(report.summary.keep_bytes)}；未归类 ${formatBytes(report.summary.unclassified_bytes)}`
    : `Safe ${formatBytes(report.summary.clean_bytes)}; confirm ${formatBytes(report.summary.confirm_bytes)}; leave alone ${formatBytes(report.summary.keep_bytes)}; unclassified ${formatBytes(report.summary.unclassified_bytes)}`)
  if (report.summary.truncated) {
    lines.push(zh
      ? `（报告共 ${report.summary.items + report.summary.dropped_items} 项，对话中仅列出前 ${report.summary.items} 项；完整数据见报告文件。）`
      : `(${report.summary.items + report.summary.dropped_items} items found; only the first ${report.summary.items} are listed here; see the report file for the rest.)`)
  }

  if (report.recommendations.length > 0) {
    lines.push('')
    lines.push(zh ? '建议先做：' : 'Do first:')
    report.recommendations.forEach((item, index) => {
      const note = item.needs_confirmation ? (zh ? '（需确认）' : ' (needs confirmation)') : ''
      lines.push(`${index + 1}. ${formatBytes(item.bytes)}  ${item.path}  风险 ${item.risk}${note}`)
      lines.push(zh ? `   建议：${item.action}` : `   Action: ${item.action}`)
    })
  }

  const groups = [
    ['clean', zh ? '可清理' : 'Safe to clean', 8],
    ['confirm', zh ? '需确认' : 'Needs confirmation', 6],
    ['keep', zh ? '别乱动' : "Don't touch", 4],
  ]
  for (const [tier, label, limit] of groups) {
    const items = report.items.filter(item => item.tier === tier).sort((a, b) => b.bytes - a.bytes)
    if (items.length === 0) continue
    lines.push('')
    lines.push(`${label}（${report.summary[`${tier}_bytes`] !== undefined ? formatBytes(report.summary[`${tier}_bytes`]) : ''}）：`)
    for (const item of items.slice(0, limit)) {
      lines.push(`- ${formatBytes(item.bytes)}  ${item.path}  风险 ${item.risk}`)
      lines.push(zh ? `  删了会怎样：${item.consequence}` : `  If deleted: ${item.consequence}`)
      lines.push(zh ? `  建议：${item.action}` : `  Action: ${item.action}`)
    }
    if (items.length > limit) {
      lines.push(zh ? `  …还有 ${items.length - limit} 项，见侧栏面板` : `  …${items.length - limit} more in the sidebar panel`)
    }
  }

  if (report.containers && report.containers.length > 0) {
    lines.push('')
    lines.push(zh ? '系统/个人目录（只读参考，不逐项列出）：' : 'System/personal folders (context only, not itemized):')
    for (const container of report.containers.slice(0, 6)) {
      lines.push(`- ${formatBytes(container.bytes)}  ${container.path}  ${container.tier === 'keep' ? (zh ? '别乱动' : "don't touch") : (zh ? '需确认' : 'needs confirmation')}`)
    }
  }

  if (report.advice.length > 0) {
    lines.push('')
    lines.push(zh ? '长期建议：' : 'Longer term:')
    for (const advice of report.advice) lines.push(`- ${advice}`)
  }

  if (report.error_codes && Object.keys(report.error_codes).length > 0) {
    lines.push('')
    lines.push(zh ? `权限/读取错误：${JSON.stringify(report.error_codes)}（通常是系统目录或其他用户目录，不是磁盘损坏）` : `Read errors: ${JSON.stringify(report.error_codes)} (usually protected system or other-user directories, not disk failure)`)
  }

  return lines.join('\n')
}

/**
 * Compact value for the agent tool; the full report stays in the file.
 */
export function compactValue(report, reportPath) {
  return {
    root: report.root,
    scanned_at: report.scanned_at,
    elapsed_seconds: report.elapsed_seconds,
    totals: report.totals,
    summary: {
      clean_bytes: report.summary.clean_bytes,
      confirm_bytes: report.summary.confirm_bytes,
      keep_bytes: report.summary.keep_bytes,
      unclassified_bytes: report.summary.unclassified_bytes,
      reclaim_now_bytes: report.summary.reclaim_now_bytes,
      reclaim_after_confirm_bytes: report.summary.reclaim_after_confirm_bytes,
    },
    recommendations: report.recommendations.slice(0, 3),
    top_items: report.items.slice(0, 12).map(item => ({
      path: item.path, bytes: item.bytes, tier: item.tier, risk: item.risk, consequence: item.consequence,
    })),
    report_path: reportPath ?? '',
  }
}
