import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFile, mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { apply } from '../index.js'
import { runPowerShellOperation } from '../elevate.js'

const MB = 1024 * 1024

async function put(base, relative, megabytes) {
  const target = path.join(base, relative)
  await mkdir(path.dirname(target), { recursive: true })
  await writeFile(target, Buffer.alloc(Math.max(1, Math.round(megabytes * MB)), 5))
  return target
}

async function makeWorkspace() {
  const base = await mkdtemp(path.join(process.cwd(), '.test-command-'))
  await put(base, path.join('Google', 'Chrome', 'User Data', 'Default', 'Cache', 'c.bin'), 1)
  await put(base, path.join('Temp', 't.tmp'), 1)
  await put(base, path.join('npm-cache', 'n.bin'), 1)
  await put(base, path.join('pnpm-store', 'p.bin'), 1)
  await put(base, path.join('project', 'node_modules', 'dep.js'), 1)
  await put(base, path.join('$WINDOWS.~BT', 'big.bin'), 2)
  await mkdir(path.join(base, 'moved'), { recursive: true })
  return base
}

function installFakeHost() {
  const commands = new Map()
  const tools = new Map()
  const ctx = {
    commands: { register: definition => { commands.set(definition.name, definition); return () => {} } },
    tools: { register: definition => { tools.set(definition.name, definition); return () => {} } },
    llm: {
      stream: async function* () {
        yield { type: 'text-delta', text: 'AI test explanation.' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    },
    agentDefaultModel: { currentSelection: () => ({ provider: 'test-provider', model: 'test-model' }) },
  }
  apply(ctx)
  return { commands, tools }
}

async function invoke(command, agent, rawInput) {
  const result = await command.handler({ agent, rawInput, signal: new AbortController().signal })
  return result
}

test('commands scan, trash, move, empty, delete, and update the report', async () => {
  const cwd = await makeWorkspace()
  try {
    const { commands, tools } = installFakeHost()
    const agent = { session: { header: { id: 'session-command', cwd } } }

    assert.ok(commands.has('disk-scan'))
    assert.ok(commands.has('disk-op'))
    assert.ok(commands.has('disk-tool'))
    assert.ok(commands.has('disk-explain'))
    assert.ok(tools.has('disk_analyze'))
    assert.ok(tools.has('disk_inspect'))

    const scan = await invoke(commands.get('disk-scan'), agent, JSON.stringify({ root: cwd, lang: 'zh' }))
    assert.equal(scan.kind, 'success')
    const reportPath = path.join(cwd, 'disk-reports', 'disk-session-command.json')
    const report = JSON.parse(await readFile(reportPath, 'utf8'))
    const item = suffix => report.items.find(entry => entry.path.toLowerCase().endsWith(suffix))
    const cache = item('\\cache')
    const temp = item('\\temp')
    const npm = item('\\npm-cache')
    const pnpm = item('\\pnpm-store')
    const modules = item('\\node_modules')
    const bt = item('\\$windows.~bt')
    assert.ok(cache && temp && npm && pnpm && modules && bt)
    assert.equal(bt.action_kind, 'system-tool')
    assert.deepEqual(modules.allowed_ops, ['trash', 'move'])

    const trash = await invoke(commands.get('disk-op'), agent, JSON.stringify({ op: 'trash', itemId: npm.id }))
    assert.equal(trash.kind, 'success')
    const trashResult = JSON.parse(trash.text)
    assert.equal(trashResult.ok, true)
    assert.equal(trashResult.method, 'recycle')
    await assert.rejects(() => stat(path.join(cwd, 'npm-cache')), /ENOENT/)
    let updated = JSON.parse(await readFile(reportPath, 'utf8'))
    assert.ok(updated.summary.recycled_bytes > 0)
    assert.ok(updated.items.find(entry => entry.id === npm.id)?.removed)

    const target = path.join(cwd, 'moved')
    const move = await invoke(commands.get('disk-op'), agent, JSON.stringify({ op: 'move', itemId: cache.id, target }))
    assert.equal(move.kind, 'success')
    assert.equal(JSON.parse(move.text).ok, true)
    assert.equal((await stat(path.join(target, 'Cache'))).isDirectory(), true)

    const empty = await invoke(commands.get('disk-op'), agent, JSON.stringify({ op: 'empty', itemId: temp.id }))
    assert.equal(empty.kind, 'success')
    const emptyResult = JSON.parse(empty.text)
    assert.equal(emptyResult.ok, true)
    assert.equal(emptyResult.remaining_bytes, 0)

    const deleteNoConfirm = await invoke(commands.get('disk-op'), agent, JSON.stringify({ op: 'delete', itemId: pnpm.id }))
    assert.equal(deleteNoConfirm.kind, 'error')
    assert.match(deleteNoConfirm.text, /CONFIRM_REQUIRED/)

    const remove = await invoke(commands.get('disk-op'), agent, JSON.stringify({ op: 'delete', itemId: pnpm.id, confirm: '删除' }))
    assert.equal(remove.kind, 'success')
    assert.equal(JSON.parse(remove.text).ok, true)
    await assert.rejects(() => stat(path.join(cwd, 'pnpm-store')), /ENOENT/)

    const notAllowed = await invoke(commands.get('disk-op'), agent, JSON.stringify({ op: 'delete', itemId: modules.id, confirm: '删除' }))
    assert.equal(notAllowed.kind, 'error')
    assert.match(notAllowed.text, /OP_NOT_ALLOWED/)

    const tool = await invoke(commands.get('disk-scan'), agent, JSON.stringify({ root: cwd, lang: 'en' }))
    assert.equal(tool.kind, 'success')
    const toolResult = await tools.get('disk_analyze').execute({ root: cwd, lang: 'en' }, {
      agent, signal: new AbortController().signal, arguments: {}, callId: 'call', name: 'disk_analyze', token: 'token',
    })
    assert.equal(toolResult.root, cwd)
    assert.ok(toolResult.report_path.endsWith('disk-session-command.json'))
    assert.ok(toolResult.recommendations.length <= 3)

    const inspect = await tools.get('disk_inspect').execute({ path: modules.path }, {
      agent, signal: new AbortController().signal, arguments: {}, callId: 'inspect', name: 'disk_inspect', token: 'token',
    })
    assert.equal(inspect.kind, 'dir')
    assert.ok(Array.isArray(inspect.topEntries))

    const explain = await invoke(commands.get('disk-explain'), agent, JSON.stringify({ itemId: modules.id, lang: 'zh' }))
    assert.equal(explain.kind, 'success')
    const explained = JSON.parse(explain.text)
    assert.equal(explained.ok, true)
    assert.equal(explained.text, 'AI test explanation.')
    const explainedReport = JSON.parse(await readFile(reportPath, 'utf8'))
    assert.equal(explainedReport.items.find(entry => entry.id === modules.id)?.ai?.text, 'AI test explanation.')
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
})

test('in-use trash returns the occupying processes for close-and-retry', async () => {
  const cwd = await makeWorkspace()
  let child
  try {
    const cache = path.join(cwd, 'Google', 'Chrome', 'User Data', 'Default', 'Cache')
    const exe = path.join(cache, 'node.exe')
    await copyFile(process.execPath, exe)
    child = spawn(exe, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', windowsHide: true })
    await new Promise(resolve => setTimeout(resolve, 1500))

    const { commands } = installFakeHost()
    const agent = { session: { header: { id: 'session-in-use', cwd } } }
    const scan = await invoke(commands.get('disk-scan'), agent, JSON.stringify({ root: cwd, lang: 'zh' }))
    assert.equal(scan.kind, 'success')
    const report = JSON.parse(await readFile(path.join(cwd, 'disk-reports', 'disk-session-in-use.json'), 'utf8'))
    const cacheItem = report.items.find(entry => entry.path.toLowerCase().endsWith('\\cache'))
    assert.ok(cacheItem)

    const answer = await invoke(commands.get('disk-op'), agent, JSON.stringify({ op: 'trash', itemId: cacheItem.id }))
    assert.equal(answer.kind, 'success')
    const result = JSON.parse(answer.text)
    assert.equal(result.ok, false)
    assert.equal(result.code, 'IN_USE')
    assert.ok(Array.isArray(result.processes))
    assert.ok(result.processes.some(process => process.pid === child.pid))

    await runPowerShellOperation('stop', cache)
    await new Promise(resolve => {
      if (child.exitCode !== null) { resolve(); return }
      child.once('exit', resolve)
      setTimeout(resolve, 5000)
    })
    assert.notEqual(child.exitCode, null)
  } finally {
    if (child && child.exitCode === null) {
      try { child.kill() } catch {}
    }
    await rm(cwd, { recursive: true, force: true })
  }
})
