import test from 'node:test'
import assert from 'node:assert/strict'
import { matchDirRule } from '../rules.js'

const id = p => matchDirRule(p.replace(/\//g, '\\').toLowerCase())?.id

test('directory matchers use literal path segments', () => {
  assert.equal(id('c:\\windows\\temp'), 'windows-temp')
  assert.equal(id('c:\\temp'), 'temp')
  assert.equal(id('c:\\tmp'), 'temp')
  assert.equal(id('c:\\tempfoo'), undefined)
  assert.equal(id('c:\\mytmp'), undefined)
  assert.equal(id('c:\\windows\\softwaredistribution\\download'), 'windows-update-download')
  assert.equal(id('c:\\windows\\winsxs'), 'winsxs')
  assert.equal(id('c:\\$recycle.bin'), 'recycle-bin')
  assert.equal(id('c:\\$windows.~bt'), 'windows-upgrade-bt')
  assert.equal(id('c:\\$windows.~ws'), 'windows-upgrade-ws')
  assert.equal(id('c:\\windows.old'), 'windows-old')
  assert.equal(id('c:\\project\\.git'), 'git')
  assert.equal(id('c:\\project\\node_modules'), 'node-modules')
  assert.equal(id('c:\\project\\.gitignore'), undefined)
  assert.equal(id('c:\\users\\me\\downloads'), 'downloads')
  assert.equal(id('c:\\users\\me\\downloads-archive'), undefined)
})
