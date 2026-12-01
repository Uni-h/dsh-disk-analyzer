/**
 * Read-only deep inspection of one disk path, used by the AI explanation flow.
 *
 * It lists top-level entries, the largest files, extensions, executable names
 * and a bounded set of small marker files (package.json, *.uproject, *.acf,
 * *.sln, README). It never writes, deletes, or follows links.
 */
import { lstat, opendir, readFile } from 'node:fs/promises'
import path from 'node:path'

const MAX_ENTRIES = 4000
const MAX_DEPTH = 5
const MAX_MARKER_BYTES = 64 * 1024

const MARKER_NAMES = new Set([
  'package.json', 'pyproject.toml', 'cargo.toml', 'readme', 'readme.md', 'readme.txt',
])
const MARKER_SUFFIXES = ['.uproject', '.acf', '.sln', '.csproj', '.uplugin']

function check(signal) {
  if (signal === undefined || signal === null) return
  if (!signal.aborted) return
  const reason = signal.reason
  throw reason instanceof Error ? reason : new Error('inspect aborted')
}

function isMarker(name) {
  const lower = name.toLowerCase()
  return MARKER_NAMES.has(lower) || MARKER_SUFFIXES.some(suffix => lower.endsWith(suffix)) || lower.endsWith('.asar')
}

function extOf(name) {
  const lower = name.toLowerCase()
  const index = lower.lastIndexOf('.')
  if (index <= 0 || index === lower.length - 1) return ''
  return lower.slice(index)
}

async function markerSummary(file, name) {
  const lower = name.toLowerCase()
  if (lower.endsWith('.asar')) return 'Electron app bundle (app.asar)'
  let text
  try {
    text = await readFile(file, 'utf8')
  } catch {
    return ''
  }
  const first = text.slice(0, 16000)
  if (lower === 'package.json') {
    try {
      const pkg = JSON.parse(first)
      const deps = Object.keys(pkg.dependencies ?? {}).slice(0, 8).join(', ')
      return `Node package${pkg.name ? ` ${pkg.name}` : ''}${pkg.version ? `@${pkg.version}` : ''}${pkg.description ? ` — ${pkg.description}` : ''}${deps ? ` (deps: ${deps})` : ''}`
    } catch {
      return 'package.json (unparseable)'
    }
  }
  if (lower.endsWith('.acf')) {
    const nameMatch = /"name"\s+"([^"]+)"/i.exec(first)
    const appId = /"appid"\s+"([^"]+)"/i.exec(first)
    return `Steam app manifest${nameMatch ? `: ${nameMatch[1]}` : ''}${appId ? ` (appid ${appId[1]})` : ''}`
  }
  if (lower.endsWith('.uproject')) {
    try {
      const project = JSON.parse(first)
      return `Unreal project${project.EngineAssociation ? ` (engine ${project.EngineAssociation})` : ''}`
    } catch {
      return 'Unreal project file'
    }
  }
  if (lower.endsWith('.sln')) return `Visual Studio solution${first.split(/\r?\n/)[0] ? `: ${first.split(/\r?\n/)[0].trim()}` : ''}`
  if (lower.endsWith('.csproj')) {
    const nameMatch = /<AssemblyName>([^<]+)<\/AssemblyName>/i.exec(first)
    return `.NET project${nameMatch ? `: ${nameMatch[1]}` : ''}`
  }
  if (lower.endsWith('.uplugin')) return 'Unreal plugin descriptor'
  if (lower.startsWith('readme')) {
    const line = first.split(/\r?\n/).find(line => line.trim() !== '') ?? ''
    return line.slice(0, 160)
  }
  return ''
}

function resolveInput(input) {
  const raw = String(input ?? '').trim().replace(/^"|"$/g, '')
  if (raw === '') {
    const error = new Error('缺少要检查的路径')
    error.code = 'BAD_PATH'
    throw error
  }
  if (/^\\\\/.test(raw) || /^\/\//.test(raw)) {
    const error = new Error('不支持检查网络路径（UNC）')
    error.code = 'UNC_UNSUPPORTED'
    throw error
  }
  return path.resolve(raw)
}

/**
 * @param {string} input - absolute local file or directory path.
 * @param {AbortSignal | undefined} signal
 */
export async function inspectPath(input, signal) {
  const target = resolveInput(input)
  const info = await lstat(target).catch((error) => {
    if (error && error.code === 'ENOENT') {
      const missing = new Error(`路径不存在：${target}`)
      missing.code = 'NOT_FOUND'
      throw missing
    }
    throw error
  })
  if (info.isSymbolicLink()) {
    const error = new Error('目标是符号链接/连接点，拒绝检查')
    error.code = 'SYMLINK_TARGET'
    throw error
  }
  const name = path.basename(target)
  if (!info.isDirectory()) {
    return {
      path: target,
      kind: 'file',
      bytes: info.size,
      name,
      extension: extOf(name),
      topEntries: [],
      topFiles: [{ path: target, bytes: info.size }],
      extensions: [{ extension: extOf(name) || '(none)', count: 1 }],
      markers: [],
      exeNames: name.toLowerCase().endsWith('.exe') ? [name] : [],
      signals: [],
      guess: [],
      truncated: false,
    }
  }

  const topEntries = []
  const files = []
  const markers = []
  const exeNames = []
  const extCounts = new Map()
  let scanned = 0
  let truncated = false

  async function walk(dir, depth) {
    check(signal)
    if (scanned >= MAX_ENTRIES) {
      truncated = true
      return
    }
    let dh
    try {
      dh = await opendir(dir)
    } catch {
      return
    }
    for await (const entry of dh) {
      check(signal)
      if (entry.isSymbolicLink()) continue
      if (scanned >= MAX_ENTRIES) {
        truncated = true
        break
      }
      const full = path.join(dir, entry.name)
      let st
      try {
        st = await lstat(full)
      } catch {
        continue
      }
      if (st.isSymbolicLink()) continue
      scanned += 1
      if (depth === 0) {
        topEntries.push({ name: entry.name, kind: st.isDirectory() ? 'dir' : 'file', bytes: st.size })
      }
      if (st.isDirectory()) {
        if (depth < MAX_DEPTH) await walk(full, depth + 1)
        continue
      }
      const ext = extOf(entry.name)
      extCounts.set(ext || '(none)', (extCounts.get(ext || '(none)') ?? 0) + 1)
      files.push({ path: full, bytes: st.size })
      if (entry.name.toLowerCase().endsWith('.exe')) exeNames.push(entry.name)
      if (isMarker(entry.name) && st.size <= MAX_MARKER_BYTES) {
        const summary = await markerSummary(full, entry.name)
        markers.push({ name: entry.name, path: full, summary })
      }
    }
  }

  await walk(target, 0)
  check(signal)

  topEntries.sort((a, b) => b.bytes - a.bytes)
  files.sort((a, b) => b.bytes - a.bytes)
  const extensions = [...extCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([extension, count]) => ({ extension, count }))

  const markerNames = new Set(markers.map(marker => marker.name.toLowerCase()))
  const hasExt = suffix => files.some(file => file.path.toLowerCase().endsWith(suffix))
  const lowerPath = target.replace(/\//g, '\\').toLowerCase()
  const signals = []
  const guess = []
  if (markerNames.has('package.json')) signals.push('node-package')
  if (/(^|\\)node_modules(\\|$)/.test(lowerPath)) signals.push('node-dependencies')
  if (hasExt('.asar') || markers.some(marker => marker.name.toLowerCase().endsWith('.asar'))) signals.push('electron')
  if (markers.some(marker => marker.name.toLowerCase().endsWith('.acf')) || /\\steamapps(\\|$)/.test(lowerPath)) signals.push('steam')
  if (markers.some(marker => marker.name.toLowerCase().endsWith('.uproject')) || hasExt('.ucas') || hasExt('.upak')) signals.push('unreal-engine')
  if (markers.some(marker => marker.name.toLowerCase().endsWith('.sln') || marker.name.toLowerCase().endsWith('.csproj'))) signals.push('dotnet')
  if (hasExt('.pak')) signals.push('game-archive')
  if (hasExt('.vhdx') || hasExt('.vmdk') || hasExt('.vdi')) signals.push('virtual-machine')

  const packageMarker = markers.find(marker => marker.name.toLowerCase() === 'package.json')
  if (packageMarker?.summary) guess.push(packageMarker.summary)
  const steamMarker = markers.find(marker => marker.name.toLowerCase().endsWith('.acf'))
  if (steamMarker?.summary) guess.push(steamMarker.summary)
  const unrealMarker = markers.find(marker => marker.name.toLowerCase().endsWith('.uproject'))
  if (unrealMarker?.summary) guess.push(unrealMarker.summary)
  if (signals.includes('unreal-engine') && !unrealMarker) guess.push('Unreal Engine game/application (Paks/ucas assets)')
  if (signals.includes('electron')) guess.push('Electron application (app.asar)')
  if (signals.includes('node-dependencies')) guess.push('Node.js dependency tree (node_modules)')
  if (signals.includes('virtual-machine')) guess.push('Virtual machine disk image(s)')

  return {
    path: target,
    kind: 'dir',
    bytes: files.reduce((sum, file) => sum + file.bytes, 0),
    name,
    topEntries: topEntries.slice(0, 25),
    topFiles: files.slice(0, 20),
    extensions,
    markers: markers
      .sort((a, b) => (a.name === 'package.json' ? -1 : b.name === 'package.json' ? 1 : 0))
      .slice(0, 12),
    exeNames: [...new Set(exeNames)].slice(0, 12),
    signals,
    guess,
    scanned,
    truncated,
  }
}

export function renderInspection(value) {
  const lines = []
  lines.push(`Disk inspect: ${value.path}`)
  lines.push(`Kind: ${value.kind}; bytes: ${value.bytes}; scanned entries: ${value.scanned ?? 1}${value.truncated ? ' (truncated)' : ''}`)
  if (value.topEntries?.length) {
    lines.push('Top-level entries:')
    for (const entry of value.topEntries.slice(0, 12)) lines.push(`- [${entry.kind}] ${entry.name}  ${entry.bytes}`)
  }
  if (value.topFiles?.length) {
    lines.push('Largest files:')
    for (const file of value.topFiles.slice(0, 12)) lines.push(`- ${file.path}  ${file.bytes}`)
  }
  if (value.markers?.length) {
    lines.push('Markers:')
    for (const marker of value.markers) lines.push(`- ${marker.path}: ${marker.summary}`)
  }
  if (value.exeNames?.length) lines.push(`Executables: ${value.exeNames.join(', ')}`)
  if (value.extensions?.length) lines.push(`Extensions: ${value.extensions.map(ext => `${ext.extension || '(none)'}×${ext.count}`).join(', ')}`)
  if (value.signals?.length) lines.push(`Signals: ${value.signals.join(', ')}`)
  if (value.guess?.length) lines.push(`Local guess: ${value.guess.join('; ')}`)
  return lines.join('\n')
}
