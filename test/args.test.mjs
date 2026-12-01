import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { parsePayload, parseRootArg } from '../analyzer.js'
import { assertSafeTarget } from '../ops.js'

test('parsePayload accepts JSON and plain paths', () => {
  assert.deepEqual(parsePayload('{"root":"D:\\\\"}'), { root: 'D:\\' })
  assert.deepEqual(parsePayload('  D:\\Games  '), { root: 'D:\\Games' })
  assert.deepEqual(parsePayload(''), {})
})

test('parseRootArg rejects UNC and resolves relative paths', () => {
  assert.throws(() => parseRootArg('\\\\server\\share', 'C:\\work'), /UNC/)
  const cwd = process.platform === 'win32' ? 'C:\\work' : '/work'
  const resolved = parseRootArg('sub', cwd)
  assert.equal(resolved, path.resolve(cwd, 'sub'))
})

test('assertSafeTarget refuses critical paths and outside-root targets', () => {
  const root = process.platform === 'win32' ? 'C:\\work' : '/work'
  const cwd = process.platform === 'win32' ? 'C:\\workspace' : '/workspace'
  assert.throws(() => assertSafeTarget(root, root, cwd), /根目录本身|根目录/)
  assert.throws(() => assertSafeTarget(path.join(path.dirname(root), 'outside'), root, cwd), /不在本次扫描/)
  if (process.platform === 'win32') {
    assert.throws(() => assertSafeTarget('C:\\', 'C:\\', cwd), /磁盘根目录/)
    assert.throws(() => assertSafeTarget('C:\\Windows\\Temp', 'C:\\', cwd), /Windows 系统目录/)
    assert.throws(() => assertSafeTarget('C:\\Users', 'C:\\', cwd), /系统\/程序目录/)
    assert.throws(() => assertSafeTarget('C:\\Users\\me', 'C:\\', cwd), /用户目录/)
    assert.throws(() => assertSafeTarget('C:\\pagefile.sys', 'C:\\', cwd), /页面\/休眠/)
  }
  const ok = path.join(root, 'cache')
  assert.equal(assertSafeTarget(ok, root, cwd), path.resolve(ok))
})
