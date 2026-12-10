/* eslint-disable @typescript-eslint/no-require-imports -- Node test loader compiles the small TypeScript module. */
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const fs = require('node:fs')
const test = require('node:test')
const ts = require('typescript')

require.extensions['.ts'] = (module, filename) => {
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  }).outputText
  module._compile(code, filename)
}

const {
  clearPendingCheckout,
  pendingStorageKey,
  readPendingCheckout,
  savePendingCheckout,
} = require('../lib/checkout/attempt.ts')

test('C3.4 stores only scoped key and quote ID, then recovers or rejects corrupt state', () => {
  const values = new Map()
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  }
  const alice = randomUUID()
  const bob = randomUUID()
  const pending = { version: 1, key: randomUUID(), quoteId: randomUUID() }
  assert.deepEqual(readPendingCheckout(storage, alice), { kind: 'none' })
  savePendingCheckout(storage, alice, pending)
  assert.deepEqual(JSON.parse(values.get(pendingStorageKey(alice))), pending)
  assert.deepEqual(readPendingCheckout(storage, alice), { kind: 'valid', value: pending })
  assert.deepEqual(readPendingCheckout(storage, bob), { kind: 'none' })
  values.set(pendingStorageKey(alice), JSON.stringify({ ...pending, phone: '+380000000000' }))
  assert.deepEqual(readPendingCheckout(storage, alice), { kind: 'invalid' })
  clearPendingCheckout(storage, alice)
  assert.deepEqual(readPendingCheckout(storage, alice), { kind: 'none' })
})
