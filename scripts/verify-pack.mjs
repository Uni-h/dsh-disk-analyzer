#!/usr/bin/env node
/**
 * Assert that the package `npm pack` would produce contains everything the
 * bundle needs at runtime, and nothing that belongs to development only.
 *
 * Run from the package root: node scripts/verify-pack.mjs
 */
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const root = process.cwd()
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
const raw = execSync('npm pack --dry-run --json --ignore-scripts', {
  cwd: root,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
})
const [info] = JSON.parse(raw)
const packed = new Set(info.files.map((file) => file.path.replaceAll('\\', '/')))
const problems = []

function requirePacked(rel, why) {
  if (!packed.has(rel)) problems.push(`${rel} is missing from the package (${why})`)
}

// Declared runtime entry points and display resources.
for (const rel of ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'locale/en.json', 'README.md']) {
  requirePacked(rel, 'declared bundle file')
}

// Every `meta.detail` document a locale declares must exist in the package.
for (const file of [...packed].filter((entry) => entry.startsWith('locale/') && entry.endsWith('.json'))) {
  const locale = JSON.parse(readFileSync(path.join(root, file), 'utf8'))
  const detail = locale?.meta?.detail
  if (typeof detail === 'string' && detail !== '') {
    requirePacked(detail.replace(/^\.\//, ''), `meta.detail in ${file}`)
  }
}

// Every relative import of a packed module must itself be packed.
for (const file of [...packed].filter((entry) => entry.endsWith('.js'))) {
  const source = readFileSync(path.join(root, file), 'utf8')
  for (const match of source.matchAll(/(?:from\s*|import\s*\(\s*)['"](\.[^'"]+)['"]/g)) {
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), match[1]))
    requirePacked(target, `imported by ${file}`)
  }
}

// Development-only files must not ship.
for (const file of packed) {
  if (file.startsWith('test/') || file.startsWith('scripts/') || file.startsWith('.github/')) {
    problems.push(`${file} should not be in the published package`)
  }
}

if (!packed.has('package.json')) problems.push('package.json is missing from the package')

if (problems.length > 0) {
  console.error(`verify-pack: ${problems.length} problem(s) in ${pkg.name}@${pkg.version}`)
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}

console.log(`verify-pack: ${pkg.name}@${pkg.version} ok (${packed.size} files)`)
