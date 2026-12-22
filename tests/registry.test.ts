import assert from 'node:assert/strict'
import test from 'node:test'

import { ProviderRegistrationError, ProviderRegistry } from '../src/registry.js'
import { PROVIDER_CONTRACT_VERSION, type ProviderContract } from '../src/contracts.js'

const contract = (id: string, overrides: Partial<ProviderContract> = {}): ProviderContract => ({
  identity: { id, title: id },
  contractVersion: PROVIDER_CONTRACT_VERSION,
  ...overrides,
})

test('register publishes a contract and list reports it', () => {
  const registry = new ProviderRegistry()
  const dispose = registry.register(contract('alpha'))
  assert.deepEqual(registry.list().map(item => item.id), ['alpha'])
  assert.equal(registry.has('alpha'), true)
  dispose()
  assert.deepEqual(registry.list(), [])
  assert.equal(registry.has('alpha'), false)
})

test('a disposer is idempotent and only removes its own registration', () => {
  const registry = new ProviderRegistry()
  const dispose = registry.register(contract('alpha'))
  dispose()
  dispose()
  assert.equal(registry.size, 0)
})

test('a duplicate provider id is refused', () => {
  const registry = new ProviderRegistry()
  registry.register(contract('alpha'))
  assert.throws(() => registry.register(contract('alpha')), ProviderRegistrationError)
})

test('an unsupported contract revision is refused', () => {
  const registry = new ProviderRegistry()
  assert.throws(
    () => registry.register(contract('alpha', { contractVersion: PROVIDER_CONTRACT_VERSION + 1 })),
    ProviderRegistrationError,
  )
})

test('a malformed provider id is refused', () => {
  const registry = new ProviderRegistry()
  assert.throws(() => registry.register(contract('Alpha')), ProviderRegistrationError)
  assert.throws(() => registry.register(contract('')), ProviderRegistrationError)
})

test('snapshot reports a throwing provider as failed and keeps the others', async () => {
  const registry = new ProviderRegistry()
  registry.register(contract('good', {
    accounts: async () => [{ id: 'a', label: 'A', status: 'active' }],
    catalog: async () => [{ id: 'm1' }],
  }))
  registry.register(contract('bad', {
    accounts: async () => { throw new Error('upstream exploded') },
  }))

  const snapshot = await registry.snapshot()
  assert.equal(snapshot.contractVersion, PROVIDER_CONTRACT_VERSION)
  assert.equal(snapshot.entries.length, 2)
  const [first, second] = snapshot.entries
  assert.equal(first?.status, 'ok')
  assert.equal(second?.status, 'failed')
  assert.match(String((second as { error: string }).error), /upstream exploded/)
})

test('snapshot of an empty registry is empty and does not reject', async () => {
  const registry = new ProviderRegistry()
  const snapshot = await registry.snapshot()
  assert.deepEqual(snapshot.entries, [])
})
