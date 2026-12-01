import { assert, test } from 'orca/testing'
import {
  fetchOrcaAccounts,
  parseOrcaAccountListJson,
  reconcileOrcaAntigravitySelection,
  removeOrcaAccount,
  selectOrcaAccount
} from './orca-cli'

const SAMPLE_LIST_JSON = JSON.stringify({
  ok: true,
  result: {
    claude: {
      accounts: [
        { id: 'cl-1', email: 'work@example.com', displayName: 'Work', needsSignIn: false },
        { id: 'cl-2', email: 'personal@example.com', needsSignIn: true }
      ],
      activeAccountId: 'cl-1',
      activeAccountIdsByRuntime: { host: 'cl-1', wsl: {} }
    },
    codex: {
      accounts: [],
      activeAccountId: null,
      systemDefault: { hasAuth: true, authKind: 'oauth', email: 'dev@example.com' }
    },
    opencode: { accounts: [], activeAccountId: null },
    devin: { accounts: [], activeAccountId: null },
    antigravity: {
      accounts: [
        {
          id: 'ag-1',
          email: 'low@gmail.com',
          usage: {
            buckets: [
              { name: 'Gemini Models · Five Hour', usedPercent: 90, windowMinutes: 300, resetsAt: 1000 },
              { name: 'Gemini Models · Weekly', usedPercent: 20, windowMinutes: 10080, resetsAt: 2000 }
            ]
          }
        },
        {
          id: 'ag-2',
          email: 'fresh@gmail.com',
          usage: {
            buckets: [
              { name: 'Gemini Models · Five Hour', usedPercent: 0, windowMinutes: 300, resetsAt: 1000 },
              { name: 'Gemini Models · Weekly', usedPercent: 10, windowMinutes: 10080, resetsAt: 2000 }
            ]
          }
        }
      ],
      activeAccountId: 'ag-1',
      selectedAccountId: 'ag-2'
    }
  }
})

test('parseOrcaAccountListJson normalizes providers, labels, and remaining quotas', () => {
  const providers = parseOrcaAccountListJson(SAMPLE_LIST_JSON)
  const ag = providers.find((p) => p.agent === 'antigravity')!
  assert.equal(ag.accounts.length, 2)
  assert.equal(ag.activeAccountId, 'ag-1')
  assert.equal(ag.selectedAccountId, 'ag-2')
  assert.equal(ag.accounts[0].active, true)
  assert.equal(ag.accounts[0].effectiveRemaining, 10)
  assert.equal(ag.accounts[1].effectiveRemaining, 90)

  const claude = providers.find((p) => p.agent === 'claude')!
  assert.equal(claude.accounts[0].label, 'Work (work@example.com)')
  assert.equal(claude.accounts[0].active, true)
  assert.equal(claude.accounts[1].needsSignIn, true)

  const codex = providers.find((p) => p.agent === 'codex')!
  assert.equal(codex.systemDefaultLabel, 'dev@example.com')
})

test('fetchOrcaAccounts and selectOrcaAccount handle missing CLI and selection calls', async () => {
  const missing = await fetchOrcaAccounts(null)
  assert.equal(missing.cliFound, false)
  assert.ok(missing.error?.includes('not found'))

  const calls: string[][] = []
  const okList = await fetchOrcaAccounts('/bin/orca', async (_exe, args) => {
    calls.push([...args])
    return { code: 0, stdout: SAMPLE_LIST_JSON, stderr: '' }
  })
  assert.equal(okList.cliFound, true)
  assert.equal(okList.error, null)
  assert.deepEqual(calls, [['account', 'list', '--json']])

  const selCalls: string[][] = []
  const switched = await selectOrcaAccount('claude', 'cl-2', '/bin/orca', async (_exe, args) => {
    selCalls.push([...args])
    return { code: 0, stdout: '{"ok":true}', stderr: '' }
  })
  assert.equal(switched.ok, true)
  assert.deepEqual(selCalls, [['account', 'select', '--agent', 'claude', '--account', 'cl-2', '--json']])
})

test('removeOrcaAccount handles missing CLI, success, and error outcomes', async () => {
  const missing = await removeOrcaAccount('antigravity', 'ag-1', null)
  assert.equal(missing.ok, false)
  assert.ok(missing.message.includes('not found'))

  const rmCalls: string[][] = []
  const okRm = await removeOrcaAccount('claude', 'cl-2', '/bin/orca', async (_exe, args) => {
    rmCalls.push([...args])
    return { code: 0, stdout: '{"ok":true}', stderr: '' }
  })
  assert.equal(okRm.ok, true)
  assert.deepEqual(rmCalls, [['account', 'rm', '--agent', 'claude', '--account', 'cl-2', '--json']])

  const failRm = await removeOrcaAccount('antigravity', 'ag-1', '/bin/orca', async () => ({
    code: 1,
    stdout: JSON.stringify({ ok: false, error: { message: 'Account is active in terminal session' } }),
    stderr: ''
  }))
  assert.equal(failRm.ok, false)
  assert.equal(failRm.message, 'Account is active in terminal session')
})

test('reconcileOrcaAntigravitySelection prefers live activeEmail over stale Orca activeAccountId', async () => {
  const providers = parseOrcaAccountListJson(SAMPLE_LIST_JSON)
  // SAMPLE_LIST_JSON has activeAccountId: 'ag-1' (low@gmail.com) and selectedAccountId: 'ag-2' (fresh@gmail.com).
  // Suppose live agy login is 'low@gmail.com' while Orca selectedAccountId is 'ag-2',
  // or live agy login is 'fresh@gmail.com' while Orca activeAccountId & selectedAccountId are stale 'ag-1'.
  const staleProviders = providers.map((p) =>
    p.agent === 'antigravity' ? { ...p, activeAccountId: 'ag-1', selectedAccountId: 'ag-1' } : p
  )
  const calls: string[][] = []
  await reconcileOrcaAntigravitySelection(staleProviders, 'fresh@gmail.com', '/bin/orca', async (_exe, args) => {
    calls.push([...args])
    return { code: 0, stdout: '{"ok":true}', stderr: '' }
  })
  assert.deepEqual(calls, [
    ['account', 'select', '--agent', 'antigravity', '--account', 'ag-2', '--json'],
    ['account', 'list', '--json']
  ])
})
