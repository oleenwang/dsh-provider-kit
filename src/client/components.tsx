/**
 * Shared React components for the provider hub UI.
 *
 * # Contracts
 *
 * 1. Every component is a pure function of its props: no fetching, no
 *    globals, no side effects. The host decides when to refresh.
 * 2. No component imports a `@deepseek-ai/dsh-client-ui-*` package. Only
 *    `react` is imported, and it is provided by the host runtime.
 * 3. Styling uses the `--dsw-alias-*` theme tokens of the host shell and own
 *    class names prefixed `dsh-kit-`, so the components cannot collide with a
 *    provider's own styles.
 * 4. A missing capability renders an explicit empty state; it never renders
 *    zeroes that look like real data.
 *
 * @module dsh-provider-kit/client/components
 */

import * as React from 'react'

import type {
  ProviderAccount,
  ProviderModel,
  QuotaSnapshot,
  QuotaWindow,
  UsageSeries,
} from '../contracts.js'

/** Theme tokens the host shell exposes. */
const token = (name: string, fallback: string): string =>
  `var(--dsw-alias-${name}, ${fallback})`

const panelStyle: React.CSSProperties = {
  border: `1px solid ${token('border-color', 'rgba(255,255,255,0.12)')}`,
  borderRadius: 8,
  padding: 12,
  background: token('surface-color', 'transparent'),
}

const mutedStyle: React.CSSProperties = {
  color: token('text-secondary-color', 'rgba(255,255,255,0.6)'),
  fontSize: 12,
}

/** Label of a quota window, falling back to the window's own label. */
export function windowLabel(window: QuotaWindow): string {
  if (window.label) return window.label
  switch (window.kind) {
    case 'session':
      return 'Session'
    case 'hour':
      return 'Hourly'
    case 'day':
      return 'Daily'
    case 'week':
      return 'Weekly'
    case 'month':
      return 'Monthly'
    default:
      return 'Cycle'
  }
}

/** Format a number with thousands separators. */
export function formatCount(value: number): string {
  if (!Number.isFinite(value)) return '--'
  return Math.round(value).toLocaleString('en-US')
}

/** Format a USD amount; small amounts keep more decimals. */
export function formatUsd(value: number): string {
  if (!Number.isFinite(value)) return '--'
  const digits = value !== 0 && Math.abs(value) < 0.01 ? 4 : 2
  return `$${value.toFixed(digits)}`
}

/** Format an ISO timestamp as a local short date-time, or a dash. */
export function formatTimestamp(iso: string | undefined): string {
  if (!iso) return '--'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '--'
  return date.toLocaleString()
}

/**
 * A horizontal quota bar for one window.
 *
 * @param props.window - the window to render.
 */
export function QuotaBar(props: { window: QuotaWindow }): React.ReactElement {
  const { window } = props
  const ratio = window.limit && window.limit > 0 ? window.used / window.limit : 0
  const percent = Math.min(100, Math.max(0, Math.round(ratio * 100)))
  const exhausted = window.limit !== null && window.used >= window.limit
  return (
    <div className="dsh-kit-quota-bar" data-testid="quota-bar">
      <div className="dsh-kit-quota-bar__head">
        <span className="dsh-kit-quota-bar__label">{windowLabel(window)}</span>
        <span
          className="dsh-kit-quota-bar__value"
          style={{ color: exhausted ? token('error-color', '#f87171') : undefined }}
        >
          {window.limit === null
            ? `${formatCount(window.used)} used`
            : `${formatCount(window.used)} / ${formatCount(window.limit)}`}
        </span>
      </div>
      <div
        className="dsh-kit-quota-bar__track"
        style={{ background: token('surface-color', 'rgba(255,255,255,0.08)') }}
      >
        <div
          className="dsh-kit-quota-bar__fill"
          style={{
            width: `${percent}%`,
            background: exhausted
              ? token('error-color', '#f87171')
              : token('accent-color', '#4f9cf9'),
          }}
        />
      </div>
      {window.resetsAt ? (
        <div className="dsh-kit-quota-bar__reset" style={mutedStyle}>
          {`Resets ${formatTimestamp(window.resetsAt)}`}
        </div>
      ) : null}
    </div>
  )
}

/**
 * All quota windows of one snapshot.
 *
 * @param props.snapshot - the snapshot to render.
 */
export function QuotaPanel(props: { snapshot: QuotaSnapshot }): React.ReactElement {
  const { snapshot } = props
  if (!snapshot.windows.length) {
    return (
      <div className="dsh-kit-quota-panel dsh-kit-empty" style={mutedStyle}>
        No quota information published.
      </div>
    )
  }
  return (
    <div className="dsh-kit-quota-panel" data-testid="quota-panel">
      {snapshot.windows.map((window, index) => (
        <QuotaBar key={`${window.kind}-${index}`} window={window} />
      ))}
      <div className="dsh-kit-quota-panel__captured" style={mutedStyle}>
        {`Captured ${formatTimestamp(snapshot.capturedAt)}`}
      </div>
    </div>
  )
}

/** The list of a provider's accounts. */
export function AccountList(props: { accounts: ProviderAccount[] }): React.ReactElement {
  const { accounts } = props
  if (!accounts.length) {
    return (
      <div className="dsh-kit-account-list dsh-kit-empty" style={mutedStyle}>
        No accounts configured.
      </div>
    )
  }
  return (
    <ul className="dsh-kit-account-list" data-testid="account-list">
      {accounts.map(account => (
        <li key={account.id} className={`dsh-kit-account dsh-kit-account--${account.status}`}>
          <span className="dsh-kit-account__label">{account.label}</span>
          <span className="dsh-kit-account__status" style={mutedStyle}>
            {account.plan ? `${account.plan} · ` : ''}
            {account.status}
          </span>
          {account.quota ? <QuotaPanel snapshot={account.quota} /> : null}
        </li>
      ))}
    </ul>
  )
}

/** One row of the usage table. */
export function UsageTable(props: { series: UsageSeries[] }): React.ReactElement {
  const { series } = props
  const points = series.flatMap(entry =>
    entry.points.map(point => ({ ...point, providerId: entry.providerId })),
  )
  if (!points.length) {
    return (
      <div className="dsh-kit-usage-table dsh-kit-empty" style={mutedStyle}>
        No usage recorded in this period.
      </div>
    )
  }
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date))
  return (
    <table className="dsh-kit-usage-table" data-testid="usage-table">
      <thead>
        <tr>
          <th>Date</th>
          <th>Provider</th>
          <th>Requests</th>
          <th>Input</th>
          <th>Output</th>
          <th>Cost</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map(point => (
          <tr key={`${point.providerId}-${point.date}`}>
            <td>{point.date}</td>
            <td>{point.providerId}</td>
            <td>{formatCount(point.requests)}</td>
            <td>{formatCount(point.inputTokens)}</td>
            <td>{formatCount(point.outputTokens)}</td>
            <td>{formatUsd(point.costUsd)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** A multi-select of models. */
export function ModelMultiSelect(props: {
  models: ProviderModel[]
  selected: readonly string[]
  onChange?: (selected: string[]) => void
}): React.ReactElement {
  const { models, selected, onChange } = props
  if (!models.length) {
    return (
      <div className="dsh-kit-model-select dsh-kit-empty" style={mutedStyle}>
        No models published.
      </div>
    )
  }
  const toggle = (id: string) => {
    if (!onChange) return
    const next = selected.includes(id)
      ? selected.filter(item => item !== id)
      : [...selected, id]
    onChange(next)
  }
  return (
    <div className="dsh-kit-model-select" data-testid="model-select">
      {models.map(model => {
        const checked = selected.includes(model.id)
        const disabled = model.available === false
        return (
          <label key={model.id} className="dsh-kit-model">
            <input
              type="checkbox"
              checked={checked}
              disabled={disabled}
              onChange={() => toggle(model.id)}
            />
            <span className="dsh-kit-model__title">{model.title ?? model.id}</span>
            {model.note ? (
              <span className="dsh-kit-model__note" style={mutedStyle}>
                {model.note}
              </span>
            ) : null}
          </label>
        )
      })}
    </div>
  )
}

/** The cost of the current session. */
export function SessionCost(props: { costUsd: number; requests?: number }): React.ReactElement {
  const { costUsd, requests } = props
  return (
    <div className="dsh-kit-session-cost" data-testid="session-cost" style={panelStyle}>
      <span className="dsh-kit-session-cost__value">{formatUsd(costUsd)}</span>
      {requests === undefined ? null : (
        <span className="dsh-kit-session-cost__requests" style={mutedStyle}>
          {`${formatCount(requests)} requests`}
        </span>
      )}
    </div>
  )
}
