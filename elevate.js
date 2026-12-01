/**
 * Windows file-operation helpers that need PowerShell (recycle bin, permanent
 * removal, clearing the recycle bin) and the optional UAC elevation path.
 *
 * The PowerShell child always writes a JSON result to a unique temp file and
 * runs with stdio ignored, so the Host never depends on pipe capture. Paths and
 * targets travel as Base64 payloads; the script only accepts the fixed
 * operations below.
 */
import { spawn } from 'node:child_process'
import { readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

const POWERSHELL = 'powershell.exe'
const RESULT_TIMEOUT_MS = 15 * 60 * 1000

function base64(value) {
  return Buffer.from(String(value), 'utf8').toString('base64')
}

function psQuote(value) {
  return `'${String(value).replace(/'/g, "''")}'`
}

function encodedCommand(script) {
  return Buffer.from(script, 'utf16le').toString('base64')
}

function resultWriter(resultPath) {
  return `[IO.File]::WriteAllText(${psQuote(resultPath)}, ($r | ConvertTo-Json -Compress), (New-Object System.Text.UTF8Encoding($false)))`
}

function scriptFor(op, target, resultPath, drive) {
  const result = resultWriter(resultPath)
  const targetB64 = op === 'empty-bin' ? '' : base64(target)
  const targetLine = op === 'empty-bin' ? '' : `$p = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String(${psQuote(targetB64)}))\n`
  const head = `$ErrorActionPreference = 'Stop'\n${targetLine}`
  if (op === 'trash') {
    return `${head}try {
  Add-Type -AssemblyName Microsoft.VisualBasic
  if ([IO.Directory]::Exists($p)) {
    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($p, [Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs, [Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin)
  } elseif ([IO.File]::Exists($p)) {
    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($p, [Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs, [Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin)
  } else {
    throw 'path not found'
  }
  $r = @{ ok = $true }
} catch {
  $r = @{ ok = $false; message = $_.Exception.Message; type = $_.Exception.GetType().Name }
}
${result}
`
  }
  if (op === 'remove') {
    return `${head}try {
  if ([IO.Directory]::Exists($p)) {
    Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction Stop
  } elseif ([IO.File]::Exists($p)) {
    Remove-Item -LiteralPath $p -Force -ErrorAction Stop
  } else {
    throw 'path not found'
  }
  $r = @{ ok = $true }
} catch {
  $r = @{ ok = $false; message = $_.Exception.Message; type = $_.Exception.GetType().Name }
}
${result}
`
  }
  if (op === 'empty') {
    return `${head}try {
  if (-not [IO.Directory]::Exists($p)) { throw 'directory not found' }
  Get-ChildItem -LiteralPath $p -Force -ErrorAction Stop | ForEach-Object {
    Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction SilentlyContinue
  }
  $r = @{ ok = $true }
} catch {
  $r = @{ ok = $false; message = $_.Exception.Message; type = $_.Exception.GetType().Name }
}
${result}
`
  }
  if (op === 'empty-bin') {
    const letter = String(drive ?? 'C').replace(/[^A-Za-z]/g, '').slice(0, 1) || 'C'
    return `try {
  Clear-RecycleBin -DriveLetter ${psQuote(letter)} -Force -ErrorAction Stop
  $r = @{ ok = $true }
} catch {
  $r = @{ ok = $false; message = $_.Exception.Message; type = $_.Exception.GetType().Name }
}
${result}
`
  }
  if (op === 'stop') {
    return `${head}try {
  if (-not [IO.Directory]::Exists($p)) { throw 'directory not found' }
  $exes = @(Get-ChildItem -LiteralPath $p -Filter *.exe -Recurse -Depth 2 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name -Unique)
  $svcList = @(Get-CimInstance Win32_Service -ErrorAction SilentlyContinue | Where-Object { $_.PathName -and $_.PathName -like "*$($p)*" -and $_.State -eq 'Running' })
  foreach ($s in $svcList) {
    try { Stop-Service -Name $s.Name -Force -ErrorAction SilentlyContinue } catch {}
  }
  Start-Sleep -Milliseconds 800
  $procs = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { ($_.ExecutablePath -and $_.ExecutablePath.StartsWith($p, [StringComparison]::OrdinalIgnoreCase)) -or ([string]::IsNullOrEmpty($_.ExecutablePath) -and $exes -contains $_.Name) })
  foreach ($proc in $procs) {
    try { Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue } catch {}
  }
  $r = @{ ok = $true }
} catch {
  $r = @{ ok = $false; message = $_.Exception.Message; type = $_.Exception.GetType().Name }
}
${result}
`
  }
  throw new Error(`unknown operation ${op}`)
}

function scanScript(target, resultPath) {
  const result = resultWriter(resultPath)
  const targetB64 = base64(target)
  return `$ErrorActionPreference = 'Stop'
$p = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String(${psQuote(targetB64)}))
try {
  if (-not [IO.Directory]::Exists($p)) { throw 'directory not found' }
  $exes = @(Get-ChildItem -LiteralPath $p -Filter *.exe -Recurse -Depth 2 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name -Unique)
  $svcList = @(Get-CimInstance Win32_Service -ErrorAction SilentlyContinue | Where-Object { $_.PathName -and $_.PathName -like "*$($p)*" -and $_.State -eq 'Running' } | Select-Object Name, DisplayName, ProcessId)
  $procs = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { ($_.ExecutablePath -and $_.ExecutablePath.StartsWith($p, [StringComparison]::OrdinalIgnoreCase)) -or ([string]::IsNullOrEmpty($_.ExecutablePath) -and $exes -contains $_.Name) })
  $map = @{}
  foreach ($proc in $procs) {
    $key = [string]$proc.ProcessId
    if (-not $map.ContainsKey($key)) {
      $svc = $svcList | Where-Object { $_.ProcessId -eq $proc.ProcessId } | Select-Object -First 1
      $map[$key] = @{ pid = [int]$proc.ProcessId; name = [string]$proc.Name; path = [string]$proc.ExecutablePath; service = if ($svc) { [string]$svc.Name } else { $null }; serviceDisplay = if ($svc) { [string]$svc.DisplayName } else { $null } }
    }
  }
  foreach ($s in $svcList) {
    $key = [string]$s.ProcessId
    if ($s.ProcessId -and -not $map.ContainsKey($key)) {
      $map[$key] = @{ pid = [int]$s.ProcessId; name = [string]$s.Name; path = $null; service = [string]$s.Name; serviceDisplay = [string]$s.DisplayName }
    }
  }
  $r = @{ ok = $true; processes = @($map.Values) }
} catch {
  $r = @{ ok = $false; message = $_.Exception.Message; type = $_.Exception.GetType().Name }
}
${result}
`
}

function runPowerShell(args, { signal, timeoutMs = RESULT_TIMEOUT_MS } = {}) {
  return new Promise((resolve) => {
    let child
    try {
      child = spawn(POWERSHELL, args, { windowsHide: true, stdio: 'ignore' })
    } catch (error) {
      resolve({ code: -1, error })
      return
    }
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (signal && onAbort) signal.removeEventListener('abort', onAbort)
      resolve(value)
    }
    const timer = setTimeout(() => {
      try { child.kill() } catch {}
      finish({ code: -2, error: new Error('操作超时') })
    }, timeoutMs)
    const onAbort = signal === undefined ? undefined : () => {
      try { child.kill() } catch {}
      finish({ code: -3, error: new Error('操作已取消') })
    }
    if (signal) {
      if (signal.aborted) {
        onAbort()
        return
      }
      signal.addEventListener('abort', onAbort, { once: true })
    }
    child.on('error', (error) => finish({ code: -1, error }))
    child.on('close', (code) => finish({ code }))
  })
}

async function readResult(resultPath) {
  try {
    const text = await readFile(resultPath, 'utf8')
    const parsed = JSON.parse(text.replace(/^\uFEFF/, ''))
    return parsed
  } catch {
    return undefined
  } finally {
    await rm(resultPath, { force: true }).catch(() => {})
  }
}

function normalizeFailure(result, fallbackCode) {
  const message = String(result?.message ?? '')
  const type = String(result?.type ?? '')
  if (/access is denied|拒绝访问|unauthorized|EPERM|EACCES/i.test(`${message} ${type}`)) {
    const error = new Error('访问被拒绝，需要管理员权限')
    error.code = 'ELEVATION_REQUIRED'
    return error
  }
  const error = new Error(message || '操作失败')
  error.code = fallbackCode
  return error
}

/**
 * Run one fixed operation, optionally elevated through a UAC prompt.
 * @param {'trash'|'remove'|'empty'|'empty-bin'|'stop'} op
 * @param {string} target
 * @param {{elevate?: boolean, drive?: string, signal?: AbortSignal}} options
 */
export async function runPowerShellOperation(op, target, options = {}) {
  if (process.platform !== 'win32') {
    const error = new Error('当前平台不支持该回收站/提权操作')
    error.code = 'UNSUPPORTED_PLATFORM'
    throw error
  }
  const resultPath = path.join(os.tmpdir(), `dsh-disk-${randomUUID()}.json`)
  const script = scriptFor(op, target, resultPath, options.drive)
  const encoded = encodedCommand(script)
  let args
  if (options.elevate === true) {
    const launcher = `$p = Start-Process -FilePath 'powershell.exe' -Verb RunAs -Wait -PassThru -ArgumentList '-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-EncodedCommand',${psQuote(encoded)}; if ($null -eq $p) { exit 1 }; exit $p.ExitCode`
    args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', launcher]
  } else {
    args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded]
  }
  const outcome = await runPowerShell(args, { signal: options.elevate === true ? undefined : options.signal })
  const result = await readResult(resultPath)
  if (result === undefined) {
    if (outcome.code === -3) {
      const error = new Error('操作已取消')
      error.code = 'ABORTED'
      throw error
    }
    const error = new Error(options.elevate === true
      ? '未获得管理员权限或提权进程未完成'
      : (outcome.error?.message ?? '操作未完成'))
    error.code = options.elevate === true ? 'ELEVATION_DENIED' : 'OP_FAILED'
    throw error
  }
  if (result.ok !== true) throw normalizeFailure(result, 'OP_FAILED')
  return { ok: true }
}

/**
 * Find processes/services whose executable lives under `target` (or whose
 * service path points into it). Read-only; returns [] on any scan failure.
 * @param {string} target
 * @param {{signal?: AbortSignal}} options
 */
export async function findBusyProcesses(target, options = {}) {
  if (process.platform !== 'win32') return []
  const resultPath = path.join(os.tmpdir(), `dsh-disk-busy-${randomUUID()}.json`)
  const script = scanScript(target, resultPath)
  const encoded = encodedCommand(script)
  await runPowerShell(['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], {
    signal: options.signal,
    timeoutMs: 30 * 1000,
  })
  const result = await readResult(resultPath)
  if (result === undefined || result.ok !== true) return []
  const list = Array.isArray(result.processes) ? result.processes : []
  return list.filter(entry => entry && (entry.pid || entry.name))
}

export function openTool(tool, drive) {
  const letter = String(drive ?? 'C').replace(/[^A-Za-z]/g, '').slice(0, 1) || 'C'
  let command
  let args = []
  if (tool === 'cleanmgr') {
    command = 'cleanmgr.exe'
    args = ['/d', `${letter}:`]
  } else if (tool === 'recycle-bin') {
    command = 'explorer.exe'
    args = ['shell:RecycleBinFolder']
  } else if (tool === 'system-protection') {
    command = 'SystemPropertiesProtection.exe'
  } else if (tool === 'virtual-memory') {
    command = 'SystemPropertiesAdvanced.exe'
  } else {
    throw new Error(`unknown tool ${tool}`)
  }
  const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true })
  child.on('error', () => {})
  child.unref()
  return { ok: true }
}
