import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { inspectPath, renderInspection } from '../inspect.js'

async function put(base, relative, content) {
  const target = path.join(base, relative)
  await mkdir(path.dirname(target), { recursive: true })
  await writeFile(target, content)
  return target
}

test('inspect identifies Steam, Unreal, and Node markers', async () => {
  const base = await mkdtemp(path.join(process.cwd(), '.test-inspect-'))
  try {
    await put(base, path.join('steamapps', 'appmanifest_123.acf'), '"AppState"\n{\n"appid"\t\t"123"\n"name"\t\t"Test Game"\n}\n')
    await put(base, path.join('Game', 'Binaries', 'Win64', 'TestGame.exe'), '')
    await put(base, path.join('Game', 'Content', 'Paks', 'pakchunk0.ucas'), Buffer.alloc(4096, 1))
    await put(base, 'package.json', JSON.stringify({ name: 'test-project', version: '1.0.0', description: 'A test project' }))
    await put(base, 'README.md', '# Test readme\nsome text')

    const result = await inspectPath(base)
    assert.equal(result.kind, 'dir')
    assert.ok(result.markers.some(marker => marker.name === 'package.json'))
    assert.ok(result.markers.some(marker => marker.name.endsWith('.acf')))
    assert.ok(result.signals.includes('steam'))
    assert.ok(result.signals.includes('unreal-engine'))
    assert.ok(result.signals.includes('node-package'))
    assert.ok(result.exeNames.includes('TestGame.exe'))
    assert.ok(result.guess.some(text => /Test Game|Test project/i.test(text)))
    const text = renderInspection(result)
    assert.match(text, /Disk inspect/)
    assert.match(text, /Signals/)
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})

test('inspect describes a single file and rejects UNC', async () => {
  const base = await mkdtemp(path.join(process.cwd(), '.test-inspect-file-'))
  try {
    const file = await put(base, 'readme.txt', 'hello')
    const result = await inspectPath(file)
    assert.equal(result.kind, 'file')
    assert.equal(result.bytes, 5)
    assert.equal(result.extension, '.txt')
    await assert.rejects(() => inspectPath('\\\\server\\share'), /UNC/)
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})
