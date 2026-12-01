import test from 'node:test'
import assert from 'node:assert/strict'
import { classify } from '../classify.js'
import { scan } from '../scan.js'
import { makeFixture } from './fixture.mjs'

async function classifyFixture(options = {}) {
  const fixture = await makeFixture()
  const scanResult = await scan(fixture.base, { minFileBytes: 1024 * 1024, workers: 2 })
  const classified = classify(scanResult, { lang: 'zh', minTopBytes: 1, minResidualBytes: 0, ...options })
  return { fixture, scanResult, classified }
}

test('classifies the three tiers and operation metadata', async () => {
  const { fixture, classified } = await classifyFixture()
  try {
    const find = suffix => classified.items.find(item => item.path.toLowerCase().endsWith(suffix))
    const bt = find('\\$windows.~bt')
    assert.ok(bt)
    assert.equal(bt.tier, 'clean')
    assert.equal(bt.action_kind, 'system-tool')
    assert.equal(bt.system_tool, 'cleanmgr')
    assert.deepEqual(bt.allowed_ops, [])

    const temp = find('\\temp')
    assert.ok(temp)
    assert.equal(temp.tier, 'clean')
    assert.deepEqual(temp.allowed_ops, ['empty'])

    const downloads = find('\\downloads')
    assert.equal(downloads, undefined)
    const downloadsContainer = classified.containers.find(container => container.path.toLowerCase().endsWith('\\downloads'))
    assert.ok(downloadsContainer)
    assert.equal(downloadsContainer.tier, 'confirm')

    const installer = classified.items.find(item => item.path.toLowerCase().endsWith('installer.bin'))
    assert.ok(installer)
    assert.equal(installer.tier, 'confirm')
    assert.deepEqual(installer.allowed_ops, ['trash', 'move'])

    const nodeModules = find('\\node_modules')
    assert.ok(nodeModules)
    assert.equal(nodeModules.tier, 'confirm')

    const winsxs = find('\\winsxs')
    assert.ok(winsxs)
    assert.equal(winsxs.tier, 'keep')
    assert.equal(winsxs.system_tool, 'dism')

    const recycle = find('\\$recycle.bin')
    assert.ok(recycle)
    assert.equal(recycle.tier, 'clean')
    assert.equal(recycle.system_tool, 'recycle-bin')

    const game2 = find('\\game2')
    assert.ok(game2)
    assert.equal(game2.tier, 'confirm')
    assert.equal(game2.category, '未识别的大目录')  } finally {
    await fixture.cleanup()
  }
})

test('items are non-overlapping and fit the scanned total', async () => {
  const { fixture, scanResult, classified } = await classifyFixture()
  try {
    const sum = classified.items.reduce((total, item) => total + item.bytes, 0)
    assert.ok(sum <= scanResult.totals.bytes)
    assert.ok(classified.unclassified >= 0)
    assert.equal(classified.tiers.clean + classified.tiers.confirm + classified.tiers.keep + classified.unclassified, scanResult.totals.bytes)
    // The pak file lives inside Game2; it must not be double-counted as a file item.
    assert.ok(!classified.items.some(item => item.path.toLowerCase().endsWith('pak.ucas')))
  } finally {
    await fixture.cleanup()
  }
})

test('recommends the largest clean item first', async () => {
  const { fixture, classified } = await classifyFixture()
  try {
    assert.ok(classified.recommendations.length > 0)
    assert.ok(classified.recommendations[0].path.toLowerCase().endsWith('\\$windows.~bt'))
  } finally {
    await fixture.cleanup()
  }
})
