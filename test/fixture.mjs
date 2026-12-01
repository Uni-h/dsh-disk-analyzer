import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

const MB = 1024 * 1024

async function put(base, relative, megabytes) {
  const target = path.join(base, relative)
  await mkdir(path.dirname(target), { recursive: true })
  await writeFile(target, Buffer.alloc(Math.max(1, Math.round(megabytes * MB)), 7))
  return target
}

export async function makeFixture() {
  const base = await mkdtemp(path.join(process.cwd(), '.test-fixture-'))
  const files = {}
  files.temp = await put(base, path.join('Temp', 't.tmp'), 1)
  files.download = await put(base, path.join('Downloads', 'installer.bin'), 2)
  files.bt = await put(base, path.join('$WINDOWS.~BT', 'big.bin'), 3)
  files.winsxs = await put(base, path.join('Windows', 'WinSxS', 'component.bin'), 1.5)
  files.pak = await put(base, path.join('Game2', 'Game', 'pak.ucas'), 2)
  files.node = await put(base, path.join('project', 'node_modules', 'dep.js'), 1)
  files.recycle = await put(base, path.join('$Recycle.Bin', 'deleted.bin'), 0.1)
  files.main = await put(base, 'main.log', 1.2)
  return {
    base,
    files,
    cleanup: () => rm(base, { recursive: true, force: true }),
  }
}
