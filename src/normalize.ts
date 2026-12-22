/**
 * Normalisation helpers -- the shared arithmetic that every provider needs to
 * turn its own upstream payload into the contract's shapes.
 *
 * # Contracts
 *
 * 1. `costOf()` prices a token count with a per-million price table and
 *    returns USD. It never returns `NaN`: a missing price yields `0`, and the
 *    caller is expected to surface "unknown price" separately.
 * 2. `aggregateUsage()` sums points of several series into one; the result's
 *    points are ordered by date ascending and identical dates are summed.
 * 3. `quotaWindow()` rejects a negative `used` and a negative `limit`, because
 *    both would make the shared progress bar meaningless.
 *
 * @module dsh-provider-kit/normalize
 */

import type { QuotaWindow, UsagePoint, UsageSeries } from './contracts.js'

/** Price table for one model, in USD per million tokens. */
export interface ModelPrice {
  inputPerMillion?: number
  outputPerMillion?: number
}

/** Token counts to price. */
export interface TokenCounts {
  inputTokens: number
  outputTokens: number
}

/**
 * Cost in USD of the given token counts under one price table.
 *
 * Missing prices contribute `0` -- the caller decides how to render "no price
 * known" -- so this function never returns `NaN` or a negative number.
 */
export function costOf(counts: TokenCounts, price: ModelPrice): number {
  const input = Math.max(0, counts.inputTokens)
  const output = Math.max(0, counts.outputTokens)
  const inputRate = Math.max(0, price.inputPerMillion ?? 0)
  const outputRate = Math.max(0, price.outputPerMillion ?? 0)
  const cost = (input / 1_000_000) * inputRate + (output / 1_000_000) * outputRate
  return Number.isFinite(cost) ? cost : 0
}

/** Totals of a usage series. */
export interface UsageTotals {
  requests: number
  inputTokens: number
  outputTokens: number
  costUsd: number
}

/** Sum the points of a series into totals. */
export function totalsOf(points: readonly UsagePoint[]): UsageTotals {
  const totals: UsageTotals = { requests: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 }
  for (const point of points) {
    totals.requests += point.requests
    totals.inputTokens += point.inputTokens
    totals.outputTokens += point.outputTokens
    totals.costUsd += point.costUsd
  }
  return totals
}

/**
 * Merge several series into one.
 *
 * Points of the same date are summed. The result keeps the series' currency
 * (the contract defines only `USD`) and is ordered by date ascending.
 */
export function mergeUsageSeries(series: readonly UsageSeries[]): UsageSeries {
  const byDate = new Map<string, UsagePoint>()
  let providerId = ''
  let accountId: string | undefined
  for (const entry of series) {
    if (!providerId) providerId = entry.providerId
    if (accountId === undefined && entry.accountId !== undefined) accountId = entry.accountId
    for (const point of entry.points) {
      const current = byDate.get(point.date)
      if (current) {
        current.requests += point.requests
        current.inputTokens += point.inputTokens
        current.outputTokens += point.outputTokens
        current.costUsd += point.costUsd
      } else {
        byDate.set(point.date, { ...point })
      }
    }
  }
  const points = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
  const merged: UsageSeries = { providerId, currency: 'USD', points }
  if (accountId !== undefined) merged.accountId = accountId
  return merged
}

/**
 * Build one quota window.
 *
 * @throws {RangeError} when `used` or `limit` is negative, or `limit` is not
 *   a finite number when it is not `null`.
 */
export function quotaWindow(
  kind: QuotaWindow['kind'],
  used: number,
  limit: number | null,
  extra: { label?: string; resetsAt?: string } = {},
): QuotaWindow {
  if (!Number.isFinite(used) || used < 0) {
    throw new RangeError(`quota used must be a finite non-negative number, got ${used}`)
  }
  if (limit !== null && (!Number.isFinite(limit) || limit < 0)) {
    throw new RangeError(`quota limit must be null or a finite non-negative number, got ${limit}`)
  }
  const window: QuotaWindow = { kind, used, limit }
  if (extra.label !== undefined) window.label = extra.label
  if (extra.resetsAt !== undefined) window.resetsAt = extra.resetsAt
  return window
}

/**
 * Fraction of a window already consumed, clamped to `[0, 1]`.
 *
 * A window without a limit has no progress to show and yields `0`.
 */
export function usedFraction(window: QuotaWindow): number {
  if (window.limit === null || window.limit <= 0) return 0
  const fraction = window.used / window.limit
  if (!Number.isFinite(fraction)) return 0
  return Math.min(1, Math.max(0, fraction))
}

/**
 * Whether a window is exhausted.
 *
 * A window is exhausted when it published a limit and the consumed amount
 * reached it. A window without a limit is never exhausted by this rule.
 */
export function isExhausted(window: QuotaWindow): boolean {
  if (window.limit === null) return false
  return window.used >= window.limit
}
