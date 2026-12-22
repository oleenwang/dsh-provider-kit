/**
 * `dsh-provider-kit` -- the Host-side entry point.
 *
 * A provider plugin imports this module to publish its contract into the
 * shared registry; a consumer (the hub UI, a diagnostic command) imports it
 * to read the registry back. The module has no Cordis dependency and no
 * upstream-specific knowledge, so it can be shared by every provider.
 *
 * @module dsh-provider-kit
 */

export * from './contracts.js'
export * from './registry.js'
export * from './normalize.js'
export * from './host/account-policy.js'

import { providerRegistry, type RegistrationDisposer } from './registry.js'
import type { ProviderContract } from './contracts.js'

/**
 * Publish a provider contract into the process-wide registry.
 *
 * @param contract - the contract to publish.
 * @returns a disposer that withdraws the publication.
 * @throws {ProviderRegistrationError} when the contract is invalid or the id
 *   is taken.
 */
export function registerProvider(contract: ProviderContract): RegistrationDisposer {
  return providerRegistry().register(contract)
}
