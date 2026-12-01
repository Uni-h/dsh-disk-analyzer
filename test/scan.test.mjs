import test from 'node:test'
import assert from 'node:assert/strict'
import { scan } from '../scan.js'
import { makeFixture } from './fixture.mjs'

test('scan totals, rollup, and largest files', async () => {
  const fixture = await makeFixture()
  try {
    const result = await scan(fixture.base, { minFileBytes: 1024 * 1024, workers: 2 })
    assert.equal(result.root, fixture.base)
    assert.equal(result.totals.files, 8)
    assert.ok(result.totals.bytes > 10 * 1024 * 1024)
    assert.equal(result.dirs.get(fixture.base), result.totals.bytes)
    const largest = result.largestFiles.map(file => file.path)
    assert.ok(largest.includes(fixture.files.bt))
    assert.ok(largest.includes(fixture.files.pak))
    assert.ok(!largest.includes(fixture.files.recycle))
  } finally {
    await fixture.cleanup()
  }
})

test('scan honors an already-aborted signal', async () => {
  const fixture = await makeFixture()
  try {
    const controller = new AbortController()
    controller.abort(new Error('stop'))
    await assert.rejects(() => scan(fixture.base, {}, controller.signal), /stop/)
  } finally {
    await fixture.cleanup()
  }
})
