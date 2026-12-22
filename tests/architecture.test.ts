import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

/** The package root, found by walking up to the `package.json`. */
function packageRoot(): string {
  let dir = fileURLToPath(new URL('.', import.meta.url))
  for (let i = 0; i < 6; i += 1) {
    if (existsSync(join(dir, 'package.json'))) return dir
    dir = join(dir, '..')
  }
  throw new Error('package.json not found above the test file')
}

const root = packageRoot()
const srcRoot = join(root, 'src')

/** Every source file of the kit, relative to `src/`. */
function sourceFiles(dir: string = srcRoot): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) {
      out.push(...sourceFiles(full))
    } else if (/\.(ts|tsx|js|mjs)$/.test(entry)) {
      out.push(full)
    }
  }
  return out
}

const files = sourceFiles()

test('the kit has source files', () => {
  assert.ok(files.length >= 5)
})

test('the kit never imports a harness package', () => {
  const offenders: string[] = []
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    const importLines = text
      .split('\n')
      .filter(line => /^\s*(import|export)\s.*from\s+['"]/.test(line))
    for (const line of importLines) {
      if (/@deepseek-ai\//.test(line) || /from\s+['"]@deepseek-ai\/cordis/.test(line)) {
        offenders.push(`${file}: ${line.trim()}`)
      }
    }
  }
  assert.deepEqual(offenders, [])
})

test('the client half never imports a harness client package', () => {
  const offenders: string[] = []
  for (const file of files.filter(item => item.includes(`${join('src', 'client')}`))) {
    const text = readFileSync(file, 'utf8')
    const importLines = text
      .split('\n')
      .filter(line => /^\s*(import|export)\s.*from\s+['"]/.test(line))
    for (const line of importLines) {
      if (/dsh-client-ui|@deepseek-ai\//.test(line)) offenders.push(`${file}: ${line.trim()}`)
    }
  }
  assert.deepEqual(offenders, [])
})

test('the client half only imports react as a runtime dependency', () => {
  const runtimeImports = new Set<string>()
  for (const file of files.filter(item => item.includes(`${join('src', 'client')}`))) {
    const text = readFileSync(file, 'utf8')
    for (const match of text.matchAll(/^\s*import\s+(?!type\b)(?:\*\s+as\s+\w+|\{[^}]*\}|\w+)\s+from\s+['"]([^'"]+)['"]/gm)) {
      const spec = match[1] ?? ''
      if (!spec.startsWith('.')) runtimeImports.add(spec)
    }
  }
  assert.deepEqual([...runtimeImports].sort(), ['react'])
})

test('the host half imports nothing outside the kit', () => {
  const runtimeImports = new Set<string>()
  for (const file of files.filter(item => !item.includes(`${join('src', 'client')}`))) {
    const text = readFileSync(file, 'utf8')
    for (const match of text.matchAll(/^\s*import\s+(?!type\b)(?:\*\s+as\s+\w+|\{[^}]*\}|\w+)\s+from\s+['"]([^'"]+)['"]/gm)) {
      const spec = match[1] ?? ''
      if (!spec.startsWith('.')) runtimeImports.add(spec)
    }
  }
  assert.deepEqual([...runtimeImports], [])
})

test('every own class name in the client half is prefixed dsh-kit-', () => {
  const offenders: string[] = []
  for (const file of files.filter(item => item.includes(`${join('src', 'client')}`))) {
    const text = readFileSync(file, 'utf8')
    for (const match of text.matchAll(/className="([^"]+)"/g)) {
      for (const name of (match[1] ?? '').split(/\s+/)) {
        if (!name.startsWith('dsh-kit-')) offenders.push(`${file}: ${name}`)
      }
    }
  }
  assert.deepEqual(offenders, [])
})
