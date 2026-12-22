# dsh-provider-kit — SPEC

**Status:** 0.1.0 (contract revision 1)

This document is the contract of the shared provider layer. It is written
before the implementation and is the arbiter of "done": an implementation that
violates it is wrong even if its tests pass.

## 1. Purpose

Two DeepSeek Harness LLM provider plugins — `@mars-sea/dsh-commandcode-provider`
and `dsh-opencode-go` — implement the same *concepts* (an account pool, a
quota readout, a usage report, a model catalog) against two unrelated
upstream protocols. The concepts must be shared so the UI can be written once,
while the protocols stay separate so each upstream can ship on its own
schedule.

`dsh-provider-kit` is that shared layer. It contains **no upstream endpoint,
header, price or login flow**. A provider that cannot be expressed with this
vocabulary does not use the kit.

## 2. Layering

```
L2  hub UI shell      dsh-provider-hub        renders every registered provider
L1  provider plugins  commandcode / opencode-go   protocol, transport, pricing
L0  this package      dsh-provider-kit        contract, registry, shared logic
```

Rules:

- **L1 must not import L2.** A provider plugin never knows the hub exists.
- **L2 must not import L1.** The hub never learns a provider's protocol.
- **L0 must not import L1 or L2.** The kit is protocol-neutral by construction.
- L1 talks to L2 only through the registry defined here.

## 3. The contract (revision 1)

A provider plugin publishes a `ProviderContract`:

| Member | Required | Meaning |
|---|---|---|
| `identity` | yes | slug, title, optional branding |
| `contractVersion` | yes | the revision the implementation satisfies |
| `accounts()` | no | the credential pool as `ProviderAccount[]` |
| `quota(accountId?)` | no | quota windows per account |
| `usage(range)` | no | usage series over a date range |
| `catalog()` | no | the model catalog |

Optional means *omit the method*, never *throw "not supported"*. The shared UI
renders the empty state for a missing capability; a thrown error is a failure
and is reported as such.

### 3.1 Invariants

1. `identity.id` matches `^[a-z0-9][a-z0-9-]*$` and is unique in the registry.
2. `QuotaWindow.used` is a finite non-negative number; `limit` is `null` or a
   finite non-negative number.
3. `QuotaSnapshot.capturedAt` and `UsagePoint.date` are ISO-8601.
4. `UsageSeries.currency` is `USD`; `costUsd` is the cost in USD.
5. `contractVersion` must be in `SUPPORTED_CONTRACT_VERSIONS` of the kit the
   provider is installed against.

### 3.2 Registry behaviour

- `register()` throws `ProviderRegistrationError` for an unsupported revision,
  a malformed id, or a duplicate id, and returns an idempotent disposer.
- `snapshot()` never rejects. A provider that throws contributes a `failed`
  entry carrying the message; every other provider is still reported.

### 3.3 Lifetime

The registry is stored on `globalThis[Symbol.for('dsh.provider-kit.registry')]`,
so two copies of the kit inside one process still share one registry. The
plugin owns the registration's lifetime: it registers inside a Cordis effect
and disposes on unload.

## 4. Shared logic

The kit owns the parts that were duplicated in both plugins and that carry no
protocol knowledge:

- `rotate()`, `markRejected()`, `markModelUnavailable()`, `backoffDelayMs()`,
  `isUsable()` — the account-pool decision rules (pool *storage* stays in the
  provider, because credential lookup is protocol specific).
- `costOf()`, `totalsOf()`, `mergeUsageSeries()`, `quotaWindow()`,
  `usedFraction()`, `isExhausted()` — the usage/cost arithmetic.

What stays in the providers: transport, wire formats, headers, model
snapshots, price tables, login flows, credential storage, and their own UI
branding.

## 5. Client half

`dsh-provider-kit/client` exports presentation components that take data as
props and never fetch it: quota bar and ring, account list, usage table, model
multi-select, session-cost display.

Constraints:

- No import of any `@deepseek-ai/dsh-client-ui-*` package (the harness client
  packages are not a module API; only `dsh.client.inject` ordering is allowed).
- `react` is the only runtime import; it is provided by the host runtime.
- Styling uses `--dsw-alias-*` theme tokens with own class names prefixed
  `dsh-kit-`.

## 6. Versioning and upgrade rules

- The kit's version and the contract revision are independent. A provider
  declares the *contract revision* it satisfies; a consumer accepts a set of
  revisions.
- A provider depends on the kit with a caret range (`^0.1.0`). The kit is a
  peer dependency of every provider so that one runtime copy serves the whole
  profile — a bundled copy would give each plugin its own registry.
- Upgrading the kit does not upgrade a provider, and upgrading a provider does
  not require a hub upgrade, as long as the contract revision is unchanged.

## 7. Acceptance criteria

| # | Criterion | Verified by |
|---|---|---|
| A1 | `register` refuses an unsupported revision, a malformed id and a duplicate id | `tests/registry.test.ts` |
| A2 | a throwing provider yields a `failed` entry, others survive | `tests/registry.test.ts` |
| A3 | cost arithmetic never returns `NaN` and treats a missing price as 0 | `tests/normalize.test.ts` |
| A4 | `rotate` never returns a rejected or cooling credential | `tests/account-policy.test.ts` |
| A5 | `markRejected` never shortens a longer cooldown | `tests/account-policy.test.ts` |
| A6 | the client components render without any harness client package | `tests/client/*.test.tsx` |
| A7 | the package builds to `lib/` with `react` external | `npm run build` |

## 8. Explicitly out of scope for revision 1

- Migrating each provider's own account-pool *storage* into the kit.
- Replacing each provider's brand-specific settings UI.
- Publishing to npm (requires registry credentials; see the repository README).
