import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import path from 'node:path'
import { reportAbsolutePath, readReport, updateReport, writeReport } from '../store.js'

function sampleReport(root) {
  return {
    v: 1,
    root,
    scanned_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    elapsed_seconds: 1,
    lang: 'zh',
    totals: { bytes: 1000, files: 1, dirs: 1, skipped_links: 0, errors: 0 },
    volume: null,
    summary: {
      clean_bytes: 600, confirm_bytes: 400, keep_bytes: 0, unclassified_bytes: 0,
      reclaim_now_bytes: 600, reclaim_after_confirm_bytes: 1000,
      freed_bytes: 0, recycled_bytes: 0, truncated: false, dropped_items: 0, items: 2,
    },
    items: [
      { id: 'a', kind: 'dir', tier: 'clean', path: path.join(root, 'a'), bytes: 600, allowed_ops: ['trash'] },
      { id: 'b', kind: 'dir', tier: 'confirm', path: path.join(root, 'b'), bytes: 400, allowed_ops: ['move'] },
    ],
    operations: [],
    recommendations: [],
    top_dirs: [],
    top_files: [],
    advice: [],
    error_codes: {},
    rules_version: 1,
  }
}

test('writes, reads, and atomically updates the per-session report', async () => {
  const cwd = await mkdtemp(path.join(process.cwd(), '.test-store-'))
  try {
    const sessionId = 'session-test'
    await writeReport(cwd, sessionId, sampleReport(cwd))
    const loaded = await readReport(cwd, sessionId)
    assert.equal(loaded.items.length, 2)
    await updateReport(cwd, sessionId, report => {
      report.items[0].removed = { op: 'trash', at: new Date().toISOString(), method: 'recycle', elevated: false }
      report.summary.clean_bytes = 0
      report.summary.recycled_bytes = 600
    })
    const updated = await readReport(cwd, sessionId)
    assert.equal(updated.summary.clean_bytes, 0)
    assert.equal(updated.summary.recycled_bytes, 600)
    assert.equal(updated.summary.items, 2)
    assert.ok(updated.updated_at)
    const leftovers = (await readdir(path.join(cwd, 'disk-reports'))).filter(name => name.endsWith('.tmp'))
    assert.deepEqual(leftovers, [])
    assert.equal(await readReport(cwd, 'missing'), null)
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
})
