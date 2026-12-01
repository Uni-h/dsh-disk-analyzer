/**
 * Apply the tier rules to a scan result and produce non-overlapping report
 * items plus totals and recommendations.
 */
import { createHash } from 'node:crypto'
import path from 'node:path'
import { matchDirRule, matchFileRule } from './rules.js'

const CONFIRM_OPS = ['trash', 'move']
const t = (zh, en) => ({ zh, en })

const UNKNOWN_DIR_RULE = {
  id: 'unknown-top-dir',
  tier: 'confirm',
  risk: 'medium',
  category: '未识别的大目录',
  actionKind: 'file-op',
  allowedOps: CONFIRM_OPS,
  systemTool: null,
  why: t('没有匹配到已知的缓存/系统规则，但占用很大', 'No known cache or system rule matched, but it uses a lot of space'),
  consequence: t('无法判断用途；删除可能丢失游戏、素材或项目数据。', 'Its purpose is unknown; deleting may lose games, media, or project data.'),
  action: t('先确认它是什么，再整目录移到其他盘或回收站', 'Confirm what it is, then move the whole folder to another drive or the Recycle Bin'),
}

const UNKNOWN_FILE_RULE = {
  id: 'unknown-file',
  tier: 'confirm',
  risk: 'medium',
  category: '未识别的大文件',
  actionKind: 'file-op',
  allowedOps: CONFIRM_OPS,
  systemTool: null,
  why: t('超过大小阈值但没有匹配到已知文件类型', 'Above the size threshold but no known file type matched'),
  consequence: t('可能是个人数据、素材或安装包；删除不可恢复。', 'May be personal data, media, or an installer; deletion is irreversible.'),
  action: t('先确认用途，再移到回收站或其他盘', 'Confirm its purpose, then move it to the Recycle Bin or another drive'),
}

/** Containers are shown for context but never selected as a single actionable item. */
const CONTAINER_RULE_IDS = new Set(['users-root', 'downloads', 'desktop', 'documents', 'media-library'])

function norm(p) {
  return p.replace(/\//g, '\\').toLowerCase()
}

function depthOf(root, p) {
  const rel = path.relative(root, p)
  if (rel === '') return 0
  return rel.split(/[\\/]/).filter(Boolean).length
}

function insideKey(parentKey, childKey) {
  if (parentKey === childKey) return false
  return childKey.startsWith(parentKey.endsWith('\\') ? parentKey : parentKey + '\\')
}

function chooseText(value, lang) {
  if (value == null) return ''
  return lang === 'en' ? (value.en ?? value.zh ?? '') : (value.zh ?? value.en ?? '')
}

function idOf(kind, p) {
  return createHash('sha1').update(`${kind}|${p.toLowerCase()}`).digest('hex').slice(0, 16)
}

function makeItem(kind, p, bytes, rule, lang, extra = {}) {
  return {
    id: idOf(kind, p),
    kind,
    tier: rule.tier,
    path: p,
    bytes,
    category: rule.category,
    risk: rule.risk,
    why: chooseText(rule.why, lang),
    consequence: chooseText(rule.consequence, lang),
    action: chooseText(rule.action, lang),
    action_kind: rule.actionKind,
    allowed_ops: [...(rule.allowedOps ?? [])],
    system_tool: rule.systemTool ?? null,
    ...extra,
  }
}

/**
 * @param {Awaited<ReturnType<import('./scan.js').scan>>} scanResult
 * @param {{lang?: 'zh'|'en', maxItems?: number, minTopBytes?: number, minResidualBytes?: number}} options
 */
export function classify(scanResult, options = {}) {
  const lang = options.lang === 'en' ? 'en' : 'zh'
  const root = scanResult.root
  const minTopBytes = options.minTopBytes ?? 5 * 1024 ** 3
  const minResidualBytes = options.minResidualBytes ?? 50 * 1024 ** 2

  const dirCandidates = []
  const containers = []
  for (const [dir, bytes] of scanResult.dirs) {
    if (dir === root) continue
    const key = norm(dir)
    const rule = matchDirRule(key)
    if (rule === undefined) continue
    if (CONTAINER_RULE_IDS.has(rule.id)) {
      containers.push({ path: dir, bytes, category: rule.category, tier: rule.tier })
      continue
    }
    dirCandidates.push({ kind: 'dir', path: dir, key, bytes, rule, depth: depthOf(root, dir) })
  }

  // Keep only the shallowest match per rule; a rule must not list every cache
  // subdirectory when its parent already represents the same thing.
  const byRule = new Map()
  for (const candidate of dirCandidates) {
    const list = byRule.get(candidate.rule.id) ?? []
    list.push(candidate)
    byRule.set(candidate.rule.id, list)
  }
  const deduped = []
  for (const list of byRule.values()) {
    list.sort((a, b) => a.depth - b.depth)
    const kept = []
    for (const candidate of list) {
      if (kept.some(parent => insideKey(parent.key, candidate.key))) continue
      kept.push(candidate)
    }
    deduped.push(...kept)
  }

  // Unknown large top-level directories are candidates too, so their size can
  // absorb the files inside them before individual files are considered.
  const dirsAtDepthOne = [...scanResult.dirs.keys()]
    .filter(p => p !== root && depthOf(root, p) === 1)
  for (const p of dirsAtDepthOne) {
    const bytes = scanResult.dirs.get(p) ?? 0
    const threshold = Math.max(minTopBytes, scanResult.totals.bytes * 0.05)
    if (bytes < threshold) continue
    const key = norm(p)
    const existing = deduped.find(c => c.key === key) ?? containers.find(c => norm(c.path) === key)
    if (existing !== undefined) continue
    dirCandidates.push({ kind: 'dir', path: p, key, bytes, rule: UNKNOWN_DIR_RULE, depth: 1 })
  }

  // Deepest first: a specific cache wins, and its ancestor keeps only the
  // residual bytes so totals never double-count.
  const pool = [...deduped, ...dirCandidates.filter(c => c.rule === UNKNOWN_DIR_RULE)]
  pool.sort((a, b) => b.depth - a.depth || b.bytes - a.bytes)

  const selected = []
  for (const candidate of pool) {
    if (selected.some(item => insideKey(item.key, candidate.key))) continue
    const descendants = selected.filter(item => insideKey(candidate.key, item.key))
    const residual = candidate.bytes - descendants.reduce((sum, item) => sum + item.bytes, 0)
    if (descendants.length > 0 && residual < minResidualBytes) continue
    selected.push({
      kind: 'dir',
      path: candidate.path,
      key: candidate.key,
      bytes: Math.max(0, descendants.length > 0 ? residual : candidate.bytes),
      rule: candidate.rule,
      depth: candidate.depth,
    })
  }

  for (const file of scanResult.largestFiles) {
    const key = norm(file.path)
    if (selected.some(item => insideKey(item.key, key))) continue
    const rule = matchFileRule(key) ?? UNKNOWN_FILE_RULE
    selected.push({ kind: 'file', path: file.path, key, bytes: file.size, rule, depth: 999, mtime: file.mtime })
  }

  const items = selected
    .filter(candidate => candidate.bytes > 0)
    .map(candidate => makeItem(
      candidate.kind,
      candidate.path,
      candidate.bytes,
      candidate.rule,
      lang,
      candidate.mtime === undefined ? {} : { mtime: Math.round(candidate.mtime) },
    ))

  const tiers = { clean: 0, confirm: 0, keep: 0 }
  for (const item of items) tiers[item.tier] += item.bytes
  const itemBytes = items.reduce((sum, item) => sum + item.bytes, 0)
  const unclassified = Math.max(0, scanResult.totals.bytes - itemBytes)

  const recommendations = []
  const clean = items.filter(item => item.tier === 'clean').sort((a, b) => b.bytes - a.bytes)
  for (const item of clean.slice(0, 3)) {
    recommendations.push({
      id: item.id, path: item.path, bytes: item.bytes, tier: item.tier, risk: item.risk,
      action: item.action, action_kind: item.action_kind, system_tool: item.system_tool,
    })
  }
  if (recommendations.length < 3) {
    const confirm = items.filter(item => item.tier === 'confirm').sort((a, b) => b.bytes - a.bytes)
    for (const item of confirm.slice(0, 3 - recommendations.length)) {
      recommendations.push({
        id: item.id, path: item.path, bytes: item.bytes, tier: item.tier, risk: item.risk,
        action: item.action, action_kind: item.action_kind, system_tool: item.system_tool,
        needs_confirmation: true,
      })
    }
  }

  const advice = []
  const upgradeItem = items.find(item => /\$windows\.~[bw][st]$/.test(norm(item.path)) || /windows\.old$/.test(norm(item.path)))
  if (upgradeItem !== undefined && upgradeItem.bytes > 5 * 1024 ** 3) {
    advice.push(lang === 'en'
      ? 'Handle Windows upgrade leftovers with Disk Cleanup first; it is the biggest safe win.'
      : '优先用「磁盘清理」处理 Windows 升级残留，这通常是最大且最安全的一块。')
  }
  const games = items.find(item => /(steamlibrary|steamapps|epic games|game2)$/.test(norm(item.path)))
  if (games !== undefined && games.bytes > 20 * 1024 ** 3) {
    advice.push(lang === 'en'
      ? 'Consider moving the game library to another drive; games are large but re-downloadable.'
      : '考虑把游戏库/Game2 整块迁到其他盘：体积大，但可以重新下载。')
  }
  const media = items.find(item => /(desktop|videos|pictures)$/.test(norm(item.path)) && item.bytes > 5 * 1024 ** 3)
  if (media !== undefined) {
    advice.push(lang === 'en'
      ? 'Personal media is usually irreplaceable; move it to another drive instead of deleting.'
      : '个人照片/视频通常不可再生，优先迁到其他盘而不是删除。')
  }
  const cache = items.find(item => item.category === '包管理器缓存' && item.bytes > 2 * 1024 ** 3)
  if (cache !== undefined) {
    advice.push(lang === 'en'
      ? 'Package-manager caches grow back; prune them periodically.'
      : '包管理器缓存会重新长回来，建议定期用 prune 清理。')
  }

  return {
    items,
    tiers,
    unclassified,
    recommendations,
    advice: advice.slice(0, 3),
    containers: containers,
  }
}
