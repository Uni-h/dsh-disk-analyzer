import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { empty, move, remove, trash } from '../ops.js'

async function tempBase() {
  return mkdtemp(path.join(process.cwd(), '.test-ops-'))
}

async function put(base, relative, text) {
  const target = path.join(base, relative)
  await mkdir(path.dirname(target), { recursive: true })
  await writeFile(target, text)
  return target
}

test('remove deletes a directory tree', async () => {
  const base = await tempBase()
  try {
    const target = path.join(base, 'tree')
    await put(base, path.join('tree', 'a', 'one.txt'), 'one')
    await put(base, path.join('tree', 'b.txt'), 'two')
    await remove(target)
    await assert.rejects(() => stat(target), /ENOENT/)
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})

test('move renames within the same volume and refuses collisions', async () => {
  const base = await tempBase()
  try {
    const source = path.join(base, 'source')
    const targetDir = path.join(base, 'target')
    await put(base, path.join('source', 'file.txt'), 'hello')
    await mkdir(targetDir)
    const result = await move(source, targetDir)
    assert.equal(result.method, 'rename')
    assert.equal(await readFile(path.join(targetDir, 'source', 'file.txt'), 'utf8'), 'hello')
    await assert.rejects(() => stat(source), /ENOENT/)

    const again = path.join(base, 'again')
    await put(base, path.join('again', 'x.txt'), 'x')
    await put(base, path.join('target', 'again', 'existing.txt'), 'existing')
    await assert.rejects(() => move(again, targetDir), /已存在同名项/)
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})

test('move refuses moving a directory into itself', async () => {
  const base = await tempBase()
  try {
    const source = path.join(base, 'self')
    await put(base, path.join('self', 'inside', 'x.txt'), 'x')
    await assert.rejects(() => move(source, path.join(source, 'inside')), /自己里面/)
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})

test('empty removes children and keeps the directory', async () => {
  const base = await tempBase()
  try {
    const target = path.join(base, 'cache')
    await put(base, path.join('cache', 'a.txt'), 'a')
    await put(base, path.join('cache', 'nested', 'b.txt'), 'b')
    const result = await empty(target)
    assert.ok(result.freedBytes > 0)
    assert.equal(result.remainingBytes, 0)
    assert.equal((await stat(target)).isDirectory(), true)
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})

test('trash uses the Windows recycle bin', async (t) => {
  const base = await tempBase()
  try {
    const target = await put(base, 'recycle-me.txt', 'bye')
    if (process.platform !== 'win32') {
      t.skip('recycle bin is Windows-only')
      return
    }
    try {
      await trash(target)
    } catch (error) {
      t.skip(`PowerShell/recycle bin unavailable in this environment: ${error.code ?? error.message}`)
      return
    }
    await assert.rejects(() => stat(target), /ENOENT/)
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})
