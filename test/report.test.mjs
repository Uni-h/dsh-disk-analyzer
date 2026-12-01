import test from 'node:test'
import assert from 'node:assert/strict'
import { classify } from '../classify.js'
import { buildReport, compactValue, renderMarkdown, formatBytes } from '../report.js'
import { scan } from '../scan.js'
import { makeFixture } from './fixture.mjs'

async function makeReport() {
  const fixture = await makeFixture()
  const scanResult = await scan(fixture.base, { minFileBytes: 1024 * 1024, workers: 2 })
  const classified = classify(scanResult, { lang: 'zh', minTopBytes: 1, minResidualBytes: 0 })
  const report = buildReport(scanResult, classified, { lang: 'zh', maxItems: 120 })
  return { fixture, scanResult, report }
}

test('report summary, top dirs, and markdown', async () => {
  const { fixture, scanResult, report } = await makeReport()
  try {
    assert.equal(report.root, scanResult.root)
    assert.equal(report.v, 1)
    assert.equal(report.summary.clean_bytes, report.items.filter(item => item.tier === 'clean').reduce((sum, item) => sum + item.bytes, 0))
    assert.ok(report.top_dirs.length > 0)
    assert.ok(report.top_files.some(file => file.path.endsWith('big.bin')))
    const bt = report.items.find(item => item.path.toLowerCase().endsWith('\\$windows.~bt'))
    assert.ok(bt)
    assert.ok(bt.files.some(file => file.path.endsWith('big.bin')))
    const game = report.items.find(item => item.path.toLowerCase().endsWith('\\game2'))
    assert.ok(game)
    assert.ok(game.children.some(child => child.path.toLowerCase().endsWith('\\game')))
    assert.ok(game.files.some(file => file.path.endsWith('pak.ucas')))
    const markdown = renderMarkdown(report)
    assert.match(markdown, /可清理/)
    assert.match(markdown, /\$WINDOWS\.~BT/)
    assert.match(markdown, /删了会怎样/)
    const value = compactValue(report, 'disk-reports/disk-x.json')
    assert.equal(value.report_path, 'disk-reports/disk-x.json')
    assert.ok(value.top_items.length > 0)
    assert.equal(formatBytes(1024), '1.0 KB')
  } finally {
    await fixture.cleanup()
  }
})

test('report caps items and marks truncation', async () => {
  const { fixture, scanResult } = await makeReport()
  try {
    const classified = classify(scanResult, { lang: 'zh', minTopBytes: 1, minResidualBytes: 0 })
    const report = buildReport(scanResult, classified, { lang: 'zh', maxItems: 2 })
    assert.equal(report.items.length, 2)
    assert.equal(report.summary.truncated, true)
    assert.ok(report.summary.dropped_items >= 1)
  } finally {
    await fixture.cleanup()
  }
})
