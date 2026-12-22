import assert from 'node:assert/strict'
import test from 'node:test'

import { costOf, isExhausted, mergeUsageSeries, quotaWindow, totalsOf, usedFraction } from '../src/normalize.js'
import type { UsageSeries } from '../src/contracts.js'

test('costOf prices tokens per million', () => {
  const cost = costOf(
    { inputTokens: 1_000_000, outputTokens: 2_000_000 },
    { inputPerMillion: 3, outputPerMillion: 15 },
  )
  assert.equal(cost, 33)
})

test('costOf treats a missing price as zero instead of NaN', () => {
  const cost = costOf({ inputTokens: 10, outputTokens: 10 }, {})
  assert.equal(cost, 0)
  assert.ok(Number.isFinite(cost))
})

test('costOf never returns a negative cost', () => {
  const cost = costOf({ inputTokens: -5, outputTokens: -5 }, { inputPerMillion: 3 })
  assert.equal(cost, 0)
})

test('mergeUsageSeries sums points of the same date and sorts by date', () => {
  const a: UsageSeries = {
    providerId: 'p',
    currency: 'USD',
    points: [
      { date: '2026-02-02', requests: 1, inputTokens: 10, outputTokens: 5, costUsd: 0.5 },
      { date: '2026-02-01', requests: 2, inputTokens: 20, outputTokens: 6, costUsd: 1 },
    ],
  }
  const b: UsageSeries = {
    providerId: 'p',
    currency: 'USD',
    points: [{ date: '2026-02-01', requests: 3, inputTokens: 30, outputTokens: 7, costUsd: 2 }],
  }
  const merged = mergeUsageSeries([a, b])
  assert.deepEqual(merged.points.map(point => point.date), ['2026-02-01', '2026-02-02'])
  const first = merged.points[0]
  assert.equal(first?.requests, 5)
  assert.equal(first?.inputTokens, 50)
  assert.equal(first?.costUsd, 3)
})

test('totalsOf sums a series', () => {
  const totals = totalsOf([
    { date: '2026-02-01', requests: 2, inputTokens: 20, outputTokens: 6, costUsd: 1 },
    { date: '2026-02-02', requests: 3, inputTokens: 30, outputTokens: 7, costUsd: 2 },
  ])
  assert.deepEqual(totals, { requests: 5, inputTokens: 50, outputTokens: 13, costUsd: 3 })
})

test('quotaWindow refuses a negative used or limit', () => {
  assert.throws(() => quotaWindow('week', -1, 10), RangeError)
  assert.throws(() => quotaWindow('week', 1, -10), RangeError)
})

test('quotaWindow accepts a null limit', () => {
  const window = quotaWindow('cycle', 12, null, { label: 'Cycle' })
  assert.equal(window.limit, null)
  assert.equal(window.label, 'Cycle')
})

test('usedFraction clamps into [0, 1] and is 0 without a limit', () => {
  assert.equal(usedFraction(quotaWindow('week', 5, 10)), 0.5)
  assert.equal(usedFraction(quotaWindow('week', 20, 10)), 1)
  assert.equal(usedFraction(quotaWindow('week', 5, null)), 0)
})

test('isExhausted only holds for a published limit', () => {
  assert.equal(isExhausted(quotaWindow('week', 10, 10)), true)
  assert.equal(isExhausted(quotaWindow('week', 9, 10)), false)
  assert.equal(isExhausted(quotaWindow('week', 100, null)), false)
})
