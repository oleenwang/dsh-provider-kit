import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

// The published package IS `lib/` (`files` + `main` + `exports`), and `lib/` is
// build output that this repository does not track. A source change that is
// never rebuilt therefore ships a package whose entry points do not exist —
// the same failure the sibling repositories catch with a byte-diff gate.
// Here the gate is content-based instead, because the build output is not
// tracked and therefore cannot be compared byte for byte across platforms.
// Windows cannot execute a `.cmd` file directly: `CreateProcess` needs a real
// executable, so `spawn` has to go through `cmd.exe` (the `shell` option).
// On Windows the whole command is one string, which keeps the arguments out
// of the shell-concatenation path entirely.
const result = process.platform === 'win32'
  ? spawnSync('npm pack --dry-run --json --ignore-scripts', { encoding: 'utf8', shell: true })
  : spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { encoding: 'utf8' })
if (result.error || result.status !== 0) {
  process.stderr.write(result.stderr ?? '')
  throw new Error(`npm pack --dry-run failed: ${result.error?.message ?? result.stderr}`)
}

const parsed = JSON.parse(result.stdout)
const entry = Array.isArray(parsed) ? parsed[0] : parsed[Object.keys(parsed)[0]]
const files = new Set((entry?.files ?? []).map(file => file.path))

const required = [
  'lib/index.js',
  'lib/index.d.ts',
  'lib/client/index.js',
  'lib/client/index.d.ts',
  'README.md',
  'LICENSE',
]

const missing = required.filter(path => !files.has(path))
assert.deepEqual(missing, [], `the packed package is missing: ${missing.join(', ')}`)

console.log(`PASS: the packed package carries all ${required.length} required paths`)
