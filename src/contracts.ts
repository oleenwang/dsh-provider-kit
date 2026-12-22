/**
 * Provider contract — the protocol-neutral vocabulary shared by every DSH LLM
 * provider plugin that plugs into {@link !ProviderRegistry}.
 *
 * # Contracts
 *
 * This module is data only: it declares shapes, never behaviour, and never
 * names an upstream endpoint, header or price. A provider plugin that imports
 * this module must be able to satisfy it without any knowledge of another
 * provider, and the shared UI must be able to render any provider from it.
 *
 * Invariants that hold for every value produced under this contract:
 *
 * 1. `ProviderIdentity.id` is a lowercase slug (`^[a-z0-9][a-z0-9-]*$`) and is
 *    unique across the registry at any moment.
 * 2. `QuotaWindow.limit` is `null` when the upstream does not publish a limit;
 *    `used` is always a finite non-negative number in the unit of `limit`.
 * 3. `QuotaSnapshot.capturedAt` and `UsagePoint.date` are ISO-8601 strings.
 * 4. Costs are expressed in USD (`UsageSeries.currency === 'USD'`).
 *
 * @module dsh-provider-kit/contracts
 */

/**
 * The contract revision this build implements.
 *
 * A provider plugin declares the revision it satisfies in
 * {@link ProviderContract.contractVersion}. The registry refuses a contract
 * whose revision it does not implement, so a hub built against revision 1 can
 * never silently consume a revision-2 provider shape.
 */
export const PROVIDER_CONTRACT_VERSION = 1

/** Contract revisions this build of the kit can consume. */
export const SUPPORTED_CONTRACT_VERSIONS: readonly number[] = [1]

/** Lowercase slug identifying a provider inside the registry. */
export type ProviderId = string

/** Lifecycle state of one credential inside a provider's account pool. */
export type AccountStatus =
  /** Usable right now. */
  | 'active'
  /** Temporarily backed off (rate limit, upstream error); will recover. */
  | 'cooldown'
  /** Quota exhausted; recovers on the upstream's own schedule. */
  | 'exhausted'
  /** Turned off by the user. */
  | 'disabled'
  /** The provider could not determine the state. */
  | 'unknown'

/**
 * Who a credential comes from. Providers map their own credential storage onto
 * this enum so the shared UI can explain the origin without knowing the
 * provider's configuration layout.
 */
export type CredentialSource =
  /** Plugin configuration (a stored key). */
  | 'settings'
  /** Process environment variable. */
  | 'environment'
  /** A file on disk (for example an upstream CLI's own auth file). */
  | 'file'
  /** The provider's own account service. */
  | 'service'
  /** Anything else. */
  | 'other'

/** Branding and display metadata of one provider. */
export interface ProviderIdentity {
  /** Stable slug, unique in the registry. */
  id: ProviderId
  /** Human readable name shown in the shared UI. */
  title: string
  /** Optional one-line subtitle (plan name, region, ...). */
  subtitle?: string
  /**
   * Optional brand colour token name or CSS colour. The shared UI only uses it
   * for a thin accent; it never paints a whole surface with it.
   */
  accent?: string
  /** Optional icon key understood by the host's icon set. */
  icon?: string
}

/** One credential in a provider's account pool. */
export interface ProviderAccount {
  /** Provider-unique account id. */
  id: string
  /** Display label (an account name, an email alias, "Default", ...). */
  label: string
  /** Current lifecycle state. */
  status: AccountStatus
  /** Plan or tier name when the upstream publishes one. */
  plan?: string
  /** Where the credential comes from. */
  credentialSource?: CredentialSource
  /** Human readable source detail (env var name, file path, ...). */
  credentialDetail?: string
  /** Quota snapshot for this account, when the provider can produce one. */
  quota?: QuotaSnapshot
}

/**
 * One quota window (a rolling 5-hour window, a weekly allowance, a monthly
 * spend cap, ...).
 */
export interface QuotaWindow {
  /**
   * Window length. `session`, `hour`, `day`, `week`, `month` and `cycle` are
   * the values the shared UI knows how to label; a provider with a different
   * window length must supply `label`.
   */
  kind: 'session' | 'hour' | 'day' | 'week' | 'month' | 'cycle'
  /** Display label; required when `kind` does not describe the window. */
  label?: string
  /** Consumed amount, in the unit of `limit`. */
  used: number
  /** Allowance, or `null` when the upstream publishes no limit. */
  limit: number | null
  /** ISO-8601 timestamp of the next reset, when known. */
  resetsAt?: string
}

/** A quota snapshot for one account of one provider. */
export interface QuotaSnapshot {
  /** Provider the snapshot belongs to. */
  providerId: ProviderId
  /** Account the snapshot belongs to, when it is account-scoped. */
  accountId?: string
  /** Plan or tier name. */
  plan?: string
  /** Quota windows, most constraining first is recommended but not required. */
  windows: QuotaWindow[]
  /** ISO-8601 timestamp of the moment the snapshot was taken. */
  capturedAt: string
}

/** One model a provider can route to. */
export interface ProviderModel {
  /** Provider-unique model id. */
  id: string
  /** Display name. */
  title?: string
  /** Context window in tokens. */
  contextWindow?: number
  /** Maximum output tokens. */
  maxOutputTokens?: number
  /** Input price per million tokens, USD. */
  inputPricePerMillion?: number
  /** Output price per million tokens, USD. */
  outputPricePerMillion?: number
  /** Whether the model accepts image input. */
  vision?: boolean
  /** Whether the model supports tool calls. */
  tools?: boolean
  /** Whether the model exposes reasoning effort. */
  reasoning?: boolean
  /** Whether the provider currently offers the model. */
  available?: boolean
  /** Free-form note rendered as a caption. */
  note?: string
}

/** One usage data point. */
export interface UsagePoint {
  /** ISO date (`YYYY-MM-DD`) the point aggregates. */
  date: string
  /** Number of requests. */
  requests: number
  /** Input tokens. */
  inputTokens: number
  /** Output tokens. */
  outputTokens: number
  /** Cost in USD. */
  costUsd: number
}

/** Aggregated usage for one account over one range. */
export interface UsageSeries {
  /** Provider the series belongs to. */
  providerId: ProviderId
  /** Account the series belongs to, when account-scoped. */
  accountId?: string
  /** Currency of `costUsd`. The contract only defines `USD`. */
  currency: 'USD'
  /** Points ordered by `date` ascending. */
  points: UsagePoint[]
}

/** A requested usage range. */
export interface UsageRange {
  /** Inclusive ISO date lower bound. */
  from: string
  /** Inclusive ISO date upper bound. */
  to: string
}

/**
 * What a provider plugin contributes to the shared registry.
 *
 * Every method is optional: a provider that cannot answer a question simply
 * omits it, and the shared UI degrades that card instead of inventing data.
 * Implementations must not throw for "not supported"; they should omit the
 * method. Throwing is reserved for genuine failures and must be reported
 * through the registry's error channel (see `ProviderRegistry.snapshot`).
 */
export interface ProviderContract {
  /** Identity and branding. */
  identity: ProviderIdentity
  /** Contract revision this implementation satisfies. */
  contractVersion: number
  /** Accounts of the provider's credential pool. */
  accounts?(): Promise<ProviderAccount[]>
  /** Quota snapshots, optionally scoped to one account. */
  quota?(accountId?: string): Promise<QuotaSnapshot[]>
  /** Usage series for a range, optionally scoped to one account. */
  usage?(range: UsageRange): Promise<UsageSeries[]>
  /** The provider's model catalog. */
  catalog?(): Promise<ProviderModel[]>
}

/**
 * One provider's contribution to a registry snapshot.
 *
 * `failed` entries carry the error message instead of data, so one broken
 * provider never removes the others from the shared UI.
 */
export type ProviderSnapshotEntry =
  | {
    status: 'ok'
    providerId: ProviderId
    identity: ProviderIdentity
    accounts: ProviderAccount[]
    quota: QuotaSnapshot[]
    usage: UsageSeries[]
    catalog: ProviderModel[]
  }
  | {
    status: 'failed'
    providerId: ProviderId
    identity: ProviderIdentity
    error: string
  }

/** The aggregated state of every registered provider at one moment. */
export interface ProviderSnapshot {
  /** Contract revision the snapshot was taken against. */
  contractVersion: number
  /** One entry per registered provider, in registration order. */
  entries: ProviderSnapshotEntry[]
}
