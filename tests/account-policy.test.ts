import assert from 'node:assert/strict'
import test from 'node:test'

import { backoffDelayMs, isUsable, markModelUnavailable, markRejected, rotate, type PoolCredential } from '../src/host/account-policy.js'

const NOW = 1_700_000_000_000

const pool = (): PoolCredential[] => [
  { id: 'a', status: 'active' },
  { id: 'b', status: 'cooldown', cooldownUntil: NOW + 60_000 },
  { id: 'c', status: 'active' },
]

test('rotate prefers the preferred credential when it is usable', () => {
  const chosen = rotate(pool(), { now: NOW, preferredId: 'c' })
  assert.equal(chosen?.id, 'c')
})

test('rotate skips a cooling credential', () => {
  const chosen = rotate(pool(), { now: NOW, preferredId: 'b' })
  assert.equal(chosen?.id, 'a')
})

test('rotate returns undefined when nothing is usable', () => {
  const chosen = rotate([{ id: 'x', status: 'disabled' }, { id: 'y', status: 'exhausted' }], { now: NOW })
  assert.equal(chosen, undefined)
})

test('rotate honours a model-bound credential', () => {
  const credentials: PoolCredential[] = [
    { id: 'a', status: 'active', modelId: 'm1' },
    { id: 'b', status: 'active' },
  ]
  assert.equal(rotate(credentials, { now: NOW, modelId: 'm2' })?.id, 'b')
  assert.equal(rotate(credentials, { now: NOW, modelId: 'm1' })?.id, 'a')
})

test('isUsable treats an expired cooldown as usable', () => {
  assert.equal(isUsable({ id: 'b', status: 'cooldown', cooldownUntil: NOW - 1 }, NOW), true)
  assert.equal(isUsable({ id: 'b', status: 'cooldown', cooldownUntil: NOW + 1 }, NOW), false)
})

test('markRejected puts the credential into cooldown and keeps the others', () => {
  const next = markRejected(pool(), 'a', { now: NOW, cooldownMs: 30_000 })
  const rejected = next.find(item => item.id === 'a')
  assert.equal(rejected?.status, 'cooldown')
  assert.equal(rejected?.cooldownUntil, NOW + 30_000)
  assert.equal(next.find(item => item.id === 'c')?.status, 'active')
})

test('markRejected does not shorten an existing longer cooldown', () => {
  const next = markRejected(
    [{ id: 'a', status: 'cooldown', cooldownUntil: NOW + 600_000 }],
    'a',
    { now: NOW, cooldownMs: 1_000 },
  )
  assert.equal(next[0]?.cooldownUntil, NOW + 600_000)
})

test('markModelUnavailable only cools a credential bound to that model', () => {
  const bound: PoolCredential[] = [{ id: 'a', status: 'active', modelId: 'm1' }]
  const cooled = markModelUnavailable(bound, 'a', 'm1', { now: NOW, cooldownMs: 1_000 })
  assert.equal(cooled[0]?.status, 'cooldown')

  const unbound: PoolCredential[] = [{ id: 'a', status: 'active' }]
  const untouched = markModelUnavailable(unbound, 'a', 'm1', { now: NOW, cooldownMs: 1_000 })
  assert.equal(untouched[0]?.status, 'active')
})

test('backoffDelayMs grows exponentially and respects the ceiling', () => {
  assert.equal(backoffDelayMs(1, 1_000, 900_000), 1_000)
  assert.equal(backoffDelayMs(2, 1_000, 900_000), 2_000)
  assert.equal(backoffDelayMs(3, 1_000, 900_000), 4_000)
  assert.equal(backoffDelayMs(20, 1_000, 900_000), 900_000)
})
