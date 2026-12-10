/* eslint-disable @typescript-eslint/no-require-imports -- Node test loader compiles the shared TypeScript schema. */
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
const { handleV1 } = require('../lib/contracts/v1/gateway.ts')

test('C3.3 BFF validates checkout and forwards one UUID key for replay and lookup', async () => {
  const origin = 'https://shop.example.test'
  const key = randomUUID()
  const productId = randomUUID()
  const delivery = {
    method: 'np_warehouse',
    cityRef: 'synthetic-city',
    warehouseRef: 'synthetic-warehouse',
  }
  const input = {
    quoteId: randomUUID(),
    contact: { firstName: 'Synthetic', lastName: 'Buyer', phone: '+380000000000' },
    delivery,
    paymentMethod: 'cash_on_delivery',
  }
  const receipt = {
    orderId: randomUUID(),
    orderNumber: 'CF-TEST',
    currency: 'UAH',
    subtotalMinor: 1234,
    discountMinor: 0,
    shippingMinor: 0,
    totalMinor: 1234,
    items: [
      {
        productId,
        productName: 'Synthetic coffee',
        productSlug: 'synthetic',
        sku: null,
        quantity: 1,
        unitPriceMinor: 1234,
        lineTotalMinor: 1234,
        currency: 'UAH',
      },
    ],
    delivery: { ...delivery, cityLabel: 'Synthetic city', warehouseLabel: 'Synthetic warehouse' },
    deliveryChargeMode: 'recipient_pays_carrier',
    carrierEstimateMinor: null,
    paymentMethod: 'cash_on_delivery',
    placedAt: '2026-12-10T12:00:00.000Z',
  }
  const calls = []
  const backend = async (path, options) => {
    calls.push({ path, options })
    return Response.json(receipt, { status: path === '/v1/orders' ? 201 : 200 })
  }
  const post = (body, idempotencyKey) =>
    new Request(`${origin}/api/v1/orders`, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
      },
      body: JSON.stringify(body),
    })
  assert.equal((await handleV1(post(input), ['orders'], backend)).status, 400)
  assert.equal(
    (await handleV1(post({ ...input, totalMinor: 1 }, key), ['orders'], backend)).status,
    400,
  )
  assert.equal(calls.length, 0)
  const created = await handleV1(post(input, key), ['orders'], backend)
  assert.equal(created.status, 201)
  assert.deepEqual(await created.json(), receipt)
  assert.equal(calls[0].path, '/v1/orders')
  assert.deepEqual(calls[0].options.headers, { 'idempotency-key': key })
  assert.deepEqual(calls[0].options.body, input)
  const recovered = await handleV1(
    new Request(`${origin}/api/v1/checkout/requests/${key}`),
    ['checkout', 'requests', key],
    backend,
  )
  assert.equal(recovered.status, 200)
  assert.deepEqual(await recovered.json(), receipt)
  assert.equal(calls[1].path, `/v1/checkout/requests/${key}`)
  const invalidResponse = await handleV1(post(input, key), ['orders'], async () =>
    Response.json({ ...receipt, totalMinor: '1234' }, { status: 201 }),
  )
  assert.equal(invalidResponse.status, 502)
})
