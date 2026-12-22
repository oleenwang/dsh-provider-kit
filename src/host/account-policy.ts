/**
 * Account rotation policy — the shared decision rules of a multi-account pool.
 *
 * The policy is pure: it takes a snapshot of the pool and returns the next
 * choice plus the new state. Each provider keeps its own transport, its own
 * credential storage and its own cooldown semantics; only the decision rules
 * are shared.
 *
 * # Contracts
 *
 * 1. `rotate()` never returns a rejected credential: a credential rejected in
 *    the current call is marked `cooldown` before the next candidate is picked.
 * 2. `rotate()` returns `undefined` only when no candidate is usable — every
 *    credential is rejected, cooling down, exhausted or disabled.
 * 3. `backoffDelayMs()` is monotonic in the attempt count and never exceeds
 *    `maxMs`.
 *
 * @module dsh-provider-kit/host/account-policy
 */

/** Lifecycle state of one credential in the pool. */
export type PoolCredentialStatus = 'active' | 'cooldown' | 'exhausted' | 'disabled'

/** One credential in the pool, as the policy sees it. */
export interface PoolCredential {
  /** Credential identity (a key reference, never the secret itself). */
  id: string
  /** Current status. */
  status: PoolCredentialStatus
  /** Epoch milliseconds until which the credential must not be used. */
  cooldownUntil?: number
  /** Whether the credential is bound to a single model. */
  modelId?: string
}

/** Options accepted by {@link rotate}. */
export interface RotateOptions {
  /** Epoch milliseconds used as "now". */
  now: number
  /** The credential the caller wants to use first, when it is usable. */
  preferredId?: string
  /** The model the request targets, for model-bound credentials. */
  modelId?: string
  /** Cooldown applied to a rejected credential. */
  cooldownMs?: number
}

/**
 * Exponential backoff with a cap.
 *
 * @param attempt - the attempt counter, starting at `1`.
 * @param baseMs - the delay of the first attempt.
 * @param maxMs - the ceiling of the delay.
 */
export function backoffDelayMs(attempt: number, baseMs = 1_000, maxMs = 900_000): number {
  const step = Math.max(1, Math.floor(attempt))
  const delay = baseMs * 2 ** (step - 1)
  return Math.min(maxMs, delay)
}

/** Whether a credential can be used right now. */
export function isUsable(credential: PoolCredential, now: number, modelId?: string): boolean {
  if (credential.status === 'disabled' || credential.status === 'exhausted') return false
  if (credential.status === 'cooldown') {
    const until = credential.cooldownUntil ?? 0
    if (until > now) return false
  }
  if (modelId !== undefined && credential.modelId !== undefined && credential.modelId !== modelId) {
    return false
  }
  return true
}

/**
 * Pick the credential to use next.
 *
 * The preferred credential wins when it is usable. Otherwise the pool is
 * scanned in its own order and the first usable credential is returned.
 *
 * @returns the chosen credential, or `undefined` when none is usable.
 */
export function rotate(credentials: readonly PoolCredential[], options: RotateOptions): PoolCredential | undefined {
  const { now, preferredId, modelId } = options
  const preferred = preferredId ? credentials.find(item => item.id === preferredId) : undefined
  if (preferred && isUsable(preferred, now, modelId)) return preferred
  for (const credential of credentials) {
    if (credential.id === preferredId) continue
    if (isUsable(credential, now, modelId)) return credential
  }
  return undefined
}

/**
 * Apply a rejection to the pool state.
 *
 * The rejected credential is put into cooldown; every other credential keeps
 * its state. The returned array is a new array with a new entry for the
 * rejected credential, so callers can rely on reference change to detect the
 * update.
 *
 * @param credentials - the current pool state.
 * @param rejectedId - the credential that failed.
 * @param options - `now` and the cooldown to apply.
 */
export function markRejected(
  credentials: readonly PoolCredential[],
  rejectedId: string,
  options: { now: number; cooldownMs?: number },
): PoolCredential[] {
  const cooldownMs = options.cooldownMs ?? backoffDelayMs(1)
  return credentials.map(credential => {
    if (credential.id !== rejectedId) return credential
    const until = Math.max(credential.cooldownUntil ?? 0, options.now + cooldownMs)
    return { ...credential, status: 'cooldown', cooldownUntil: until }
  })
}

/**
 * Apply a model-specific rejection to the pool state.
 *
 * Only a credential bound to exactly that model is put into cooldown. A
 * credential bound to another model, or to no model at all, keeps its state:
 * a failure that names one model says nothing about the credential's other
 * models, and cooling it would block models that still work.
 */
export function markModelUnavailable(
  credentials: readonly PoolCredential[],
  rejectedId: string,
  modelId: string,
  options: { now: number; cooldownMs?: number },
): PoolCredential[] {
  const target = credentials.find(item => item.id === rejectedId)
  if (!target || target.modelId !== modelId) {
    return [...credentials]
  }
  return markRejected(credentials, rejectedId, options)
}
