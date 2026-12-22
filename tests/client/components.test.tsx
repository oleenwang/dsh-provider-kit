import assert from 'node:assert/strict'
import test from 'node:test'

import * as React from 'react'

import {
  AccountList,
  ModelMultiSelect,
  QuotaBar,
  QuotaPanel,
  SessionCost,
  UsageTable,
  formatCount,
  formatUsd,
  windowLabel,
} from '../../src/client/components.js'

/** Flatten a React element tree into a list of elements. */
function flatten(node: React.ReactNode): React.ReactElement[] {
  const out: React.ReactElement[] = []
  const visit = (current: React.ReactNode) => {
    if (Array.isArray(current)) {
      current.forEach(visit)
      return
    }
    if (!React.isValidElement(current)) return
    out.push(current)
    const children = (current.props as { children?: React.ReactNode }).children
    if (children !== undefined) visit(children)
  }
  visit(node)
  return out
}

/** Collect every rendered text of a tree. */
function texts(node: React.ReactNode): string[] {
  return flatten(node)
    .map(element => (element.props as { children?: unknown }).children)
    .filter((child): child is string => typeof child === 'string')
}

test('windowLabel falls back to the window kind', () => {
  assert.equal(windowLabel({ kind: 'week', used: 1, limit: 2 }), 'Weekly')
  assert.equal(windowLabel({ kind: 'cycle', label: 'Billing cycle', used: 1, limit: 2 }), 'Billing cycle')
})

test('formatCount and formatUsd never render NaN', () => {
  assert.equal(formatCount(Number.NaN), '--')
  assert.equal(formatUsd(Number.NaN), '--')
  assert.equal(formatUsd(0.001234), '$0.0012')
  assert.equal(formatUsd(0.1234), '$0.12')
  assert.equal(formatUsd(1.5), '$1.50')
})

test('QuotaBar renders the used and limit values', () => {
  const bar = QuotaBar({ window: { kind: 'week', used: 5, limit: 10 } })
  const rendered = texts(bar)
  assert.ok(rendered.some(text => text.includes('5')))
  assert.ok(rendered.some(text => text.includes('10')))
})

test('QuotaBar of a window without limit says used only', () => {
  const bar = QuotaBar({ window: { kind: 'cycle', used: 42, limit: null } })
  assert.ok(texts(bar).some(text => text.includes('42 used')))
})

test('QuotaPanel of an empty snapshot renders the empty state', () => {
  const panel = QuotaPanel({
    snapshot: { providerId: 'p', windows: [], capturedAt: '2026-02-01T00:00:00Z' },
  })
  assert.ok(texts(panel).some(text => text.includes('No quota information')))
})

test('AccountList of no accounts renders the empty state', () => {
  assert.ok(texts(AccountList({ accounts: [] })).some(text => text.includes('No accounts')))
})

test('AccountList renders one entry per account', () => {
  const list = AccountList({
    accounts: [
      { id: 'a', label: 'Primary', status: 'active', plan: 'Pro' },
      { id: 'b', label: 'Backup', status: 'cooldown' },
    ],
  })
  const elements = flatten(list)
  const items = elements.filter(element =>
    (element.props as { className?: string }).className?.includes('dsh-kit-account '),
  )
  assert.equal(items.length, 2)
})

test('UsageTable of no series renders the empty state', () => {
  assert.ok(texts(UsageTable({ series: [] })).some(text => text.includes('No usage recorded')))
})

test('UsageTable renders one row per point', () => {
  const table = UsageTable({
    series: [
      {
        providerId: 'p',
        currency: 'USD',
        points: [
          { date: '2026-02-02', requests: 1, inputTokens: 2, outputTokens: 3, costUsd: 0.5 },
          { date: '2026-02-01', requests: 4, inputTokens: 5, outputTokens: 6, costUsd: 1.25 },
        ],
      },
    ],
  })
  const rows = flatten(table).filter(element => element.type === 'tr')
  // one header row plus two body rows
  assert.equal(rows.length, 3)
})

test('ModelMultiSelect renders a checkbox per model and reports toggles', () => {
  const changes: string[][] = []
  const element = ModelMultiSelect({
    models: [
      { id: 'm1', title: 'Model One' },
      { id: 'm2', title: 'Model Two', available: false },
    ],
    selected: ['m1'],
    onChange: next => changes.push(next),
  })
  const boxes = flatten(element).filter(item => item.type === 'input')
  assert.equal(boxes.length, 2)
  assert.equal((boxes[0]?.props as { checked: boolean }).checked, true)
  assert.equal((boxes[1]?.props as { disabled: boolean }).disabled, true)
  ;(boxes[1]?.props as { onChange: () => void }).onChange()
  assert.deepEqual(changes.at(-1), ['m1', 'm2'])
})

test('SessionCost renders the amount and the request count', () => {
  const rendered = texts(SessionCost({ costUsd: 2.5, requests: 12 }))
  assert.ok(rendered.some(text => text.includes('$2.50')))
  assert.ok(rendered.some(text => text.includes('12 requests')))
})
