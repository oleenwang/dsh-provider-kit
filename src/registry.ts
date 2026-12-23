/**
 * The provider registry -- the single meeting point between provider plugins
 * and any consumer (the shared hub UI, another provider, a diagnostic
 * command).
 *
 * # Contracts
 *
 * 1. `register` rejects a contract whose `contractVersion` is not in
 *    {@link SUPPORTED_CONTRACT_VERSIONS}, and rejects a duplicate
 *    {@link ProviderIdentity.id}. It returns a disposer that removes exactly
 *    that registration and is safe to call more than once.
 * 2. `list()` returns identities in registration order.
 * 3. `snapshot()` never rejects: a provider whose method throws is reported as
 *    a failed entry with the error message, and the other providers are still
 *    returned. The registry is a diagnostic surface; one broken provider must
 *    not blank the whole panel.
 *
 * Invariant: at any moment, at most one registration exists per provider id.
 *
 * # Lifetime
 *
 * The registry lives on a `globalThis` symbol so that two copies of this
 * package inside one process (for example two plugin bundles that each
 * vendored their own copy) still observe the same registrations. A plugin
 * that bundles its own copy of the kit therefore still shows up in the hub.
 *
 * @module dsh-provider-kit/registry
 */

import {
  PROVIDER_CONTRACT_VERSION,
  SUPPORTED_CONTRACT_VERSIONS,
  type ProviderAccount,
  type ProviderContract,
  type ProviderId,
  type ProviderIdentity,
  type ProviderModel,
  type ProviderSnapshot,
  type ProviderSnapshotEntry,
  type QuotaSnapshot,
  type UsageRange,
  type UsageSeries,
} from './contracts.js'

export type { ProviderSnapshotEntry } from './contracts.js'

/** Removes one registration. Calling it twice is a no-op. */
export interface RegistrationDisposer {
  (): void
}

/** Error thrown when a contract cannot be registered. */
export class ProviderRegistrationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ProviderRegistrationError'
  }
}

/**
 * A registry of provider contracts.
 *
 * The class is plain TypeScript with no Cordis dependency; the plugin wiring
 * owns the lifetime of the registration through the returned disposer.
 */
export class ProviderRegistry {
  private readonly entries = new Map<ProviderId, { contract: ProviderContract; disposed: boolean }>()

  /**
   * Register a provider contract.
   *
   * @param contract - the contract to register.
   * @returns a disposer removing the registration.
   * @throws {ProviderRegistrationError} when the contract revision is
   *   unsupported, the id is malformed, or the id is already registered.
   */
  register(contract: ProviderContract): RegistrationDisposer {
    const id = contract?.identity?.id
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(id)) {
      throw new ProviderRegistrationError(`invalid provider id: ${JSON.stringify(id)}`)
    }
    if (!SUPPORTED_CONTRACT_VERSIONS.includes(contract.contractVersion)) {
      throw new ProviderRegistrationError(
        `provider ${id} declares contract revision ${contract.contractVersion}; this build supports ${SUPPORTED_CONTRACT_VERSIONS.join(', ')}`,
      )
    }
    if (this.entries.has(id)) {
      throw new ProviderRegistrationError(`provider ${id} is already registered`)
    }
    const entry = { contract, disposed: false }
    this.entries.set(id, entry)
    return () => {
      if (entry.disposed) return
      entry.disposed = true
      if (this.entries.get(id) === entry) this.entries.delete(id)
    }
  }

  /** Identities of the registered providers, in registration order. */
  list(): ProviderIdentity[] {
    return [...this.entries.values()].map(entry => entry.contract.identity)
  }

  /** The contract registered under `id`, if any. */
  get(id: ProviderId): ProviderContract | undefined {
    return this.entries.get(id)?.contract
  }

  /** Whether a provider is registered under `id`. */
  has(id: ProviderId): boolean {
    return this.entries.has(id)
  }

  /** The number of registered providers. */
  get size(): number {
    return this.entries.size
  }

  /** Remove every registration. Used by tests and by profile resets. */
  clear(): void {
    this.entries.clear()
  }

  /**
   * Collect the current state of every registered provider.
   *
   * A provider that throws in any of its methods contributes a `failed` entry
   * carrying the error message; the other providers are unaffected.
   *
   * @param range - the usage range to request; providers that do not implement
   *   `usage` contribute an empty list.
   */
  async snapshot(range?: UsageRange): Promise<ProviderSnapshot> {
    const entries: ProviderSnapshotEntry[] = []
    for (const { contract } of this.entries.values()) {
      const identity = contract.identity
      try {
        entries.push({
          status: 'ok',
          providerId: identity.id,
          identity,
          accounts: contract.accounts ? await contract.accounts() : [],
          quota: contract.quota ? await contract.quota() : [],
          usage: contract.usage && range ? await contract.usage(range) : [],
          catalog: contract.catalog ? await contract.catalog() : [],
        })
      } catch (error) {
        entries.push({
          status: 'failed',
          providerId: identity.id,
          identity,
          error: error instanceof Error ? error.message : String(error),
        })
      }
    }
    return { contractVersion: PROVIDER_CONTRACT_VERSION, entries }
  }
}

const REGISTRY_KEY = Symbol.for('dsh.provider-kit.registry')

/**
 * Structural check for a registry-like value.
 *
 * `instanceof ProviderRegistry` fails when a second copy of this package is
 * loaded in the same process (bundled twice, different realms), which would
 * create a second registry and split the providers across two registries.
 * Duck-typing keeps one registry in that case.
 */
function isRegistry(value: unknown): value is ProviderRegistry {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Partial<ProviderRegistry>
  return (
    typeof candidate.register === 'function' &&
    typeof candidate.list === 'function' &&
    typeof candidate.snapshot === 'function'
  )
}

/**
 * The process-wide registry.
 *
 * Backed by a `globalThis` symbol so that duplicated copies of this package in
 * one process share one registry.
 */
export function providerRegistry(): ProviderRegistry {
  const host = globalThis as Record<symbol, unknown>
  const existing = host[REGISTRY_KEY]
  if (isRegistry(existing)) return existing
  const created = new ProviderRegistry()
  host[REGISTRY_KEY] = created
  return created
}
