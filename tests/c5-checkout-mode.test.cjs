/* eslint-disable @typescript-eslint/no-require-imports -- Node's test runner loads the pure TypeScript checkout gate. */
const assert = require('node:assert/strict')
const test = require('node:test')
const { getCheckoutMode, isCheckoutWrite } = require('../lib/checkout/mode.ts')

test('production checkout requires its own live flag and never inherits the staging flag', () => {
  assert.equal(getCheckoutMode({ VERCEL_ENV: 'production' }), 'disabled')
  assert.equal(
    getCheckoutMode({ VERCEL_ENV: 'production', COFFEO_TEST_CHECKOUT_UI: '1' }),
    'disabled',
  )
  assert.equal(getCheckoutMode({ VERCEL_ENV: 'production', COFFEO_LIVE_CHECKOUT: '1' }), 'live')
  assert.equal(
    getCheckoutMode({
      VERCEL_ENV: 'production',
      COFFEO_LIVE_CHECKOUT: '1',
      COFFEO_TEST_CHECKOUT_UI: '1',
    }),
    'disabled',
  )
})

test('staging checkout remains test-only and a live flag cannot enable preview checkout', () => {
  assert.equal(getCheckoutMode({ VERCEL_ENV: 'preview', COFFEO_TEST_CHECKOUT_UI: '1' }), 'test')
  assert.equal(getCheckoutMode({ COFFEO_TEST_CHECKOUT_UI: '1' }), 'test')
  assert.equal(getCheckoutMode({ VERCEL_ENV: 'preview', COFFEO_LIVE_CHECKOUT: '1' }), 'disabled')
  assert.equal(getCheckoutMode({ VERCEL_ENV: 'preview' }), 'disabled')
})

test('disabled checkout blocks only new quotes and orders, preserving receipt recovery', () => {
  assert.equal(isCheckoutWrite('POST', ['checkout', 'quotes']), true)
  assert.equal(isCheckoutWrite('POST', ['orders']), true)
  assert.equal(isCheckoutWrite('GET', ['checkout', 'requests', 'saved-key']), false)
  assert.equal(isCheckoutWrite('GET', ['orders']), false)
  assert.equal(isCheckoutWrite('POST', ['admin', 'orders', 'order-id', 'actions']), false)
  assert.equal(isCheckoutWrite('POST', ['checkout', 'unknown']), false)
})
