/* eslint-disable @typescript-eslint/no-require-imports -- Node test loader compiles contract TypeScript. */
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
const {
  productCreateInput,
  productPatchInput,
  stockAdjustmentResponse,
} = require('../lib/contracts/v1/schema.ts')
const {
  emptyProductForm,
  formToCreate,
  formToPatch,
  moneyToMinor,
  productFormFromDTO,
} = require('../lib/products/admin-form.ts')

test('C2.5 form maps UAH, coffee details and explicit nulls to strict API DTOs', () => {
  const values = {
    ...emptyProductForm(),
    name: 'Synthetic coffee',
    sku: 'syn-25',
    price: '345,67',
    initialStockQuantity: '7',
    roast: 'Medium',
    weightGrams: '250',
    arabicaPercent: '100',
    robustaPercent: '0',
    flavorNotes: 'Chocolate, Orange',
    brewingMethods: 'Espresso, V60',
  }
  const created = formToCreate(values)
  assert.equal(productCreateInput.safeParse(created).success, true)
  assert.equal(created.priceMinor, 34567)
  assert.equal(created.initialStockQuantity, 7)
  assert.equal(created.sku, 'SYN-25')
  assert.equal(created.coffeeDetails.weightGrams, 250)
  assert.deepEqual(created.coffeeDetails.flavorNotes, ['Chocolate', 'Orange'])
  assert.equal(moneyToMinor('0.01'), 1)
  assert.throws(() => moneyToMinor('12.345'))

  const product = {
    id: randomUUID(),
    revision: 4,
    category: 'Coffee',
    currency: 'UAH',
    priceMinor: 34567,
    name: 'Synthetic coffee',
    sku: 'SYN-25',
    description: null,
    imageUrl: null,
    isActive: true,
    stockQuantity: 7,
    coffeeDetails: {
      coffeeType: 'Beans',
      roast: 'Medium',
      originCountry: null,
      region: null,
      farm: null,
      processingStation: null,
      variety: null,
      processingMethod: null,
      altitudeMin: null,
      altitudeMax: null,
      scaScore: null,
      arabicaPercent: 100,
      robustaPercent: 0,
      weightGrams: 250,
      roastDate: null,
      flavorNotes: ['Chocolate', 'Orange'],
      brewingMethods: ['Espresso', 'V60'],
    },
  }
  const edit = productFormFromDTO(product)
  assert.equal(edit.flavorNotes, 'Chocolate, Orange')
  const patch = formToPatch({ ...edit, category: 'Equipment' }, product)
  assert.equal(productPatchInput.safeParse(patch).success, true)
  assert.equal(patch.expectedRevision, 4)
  assert.equal(patch.coffeeDetails, null)
  assert.equal('stockQuantity' in patch, false)
  assert.equal('initialStockQuantity' in patch, false)

  const historical = { ...product, category: 'Equipment', currency: 'USD', coffeeDetails: null }
  const historicalEdit = productFormFromDTO(historical)
  assert.equal(historicalEdit.price, '')
  const metadataOnly = formToPatch(historicalEdit, historical)
  assert.equal('priceMinor' in metadataOnly, false)
  assert.equal('currency' in metadataOnly, false)
  assert.equal(formToPatch({ ...historicalEdit, price: '101.25' }, historical).priceMinor, 10125)
})

test('C2.5 BFF validates stock action and preserves the movement response', async () => {
  const id = randomUUID()
  const operationId = randomUUID()
  const movement = {
    id: randomUUID(),
    productId: id,
    delta: -2,
    balanceAfter: 3,
    reason: 'Synthetic count',
    operationId,
    createdAt: '2026-12-01T00:00:00.000Z',
  }
  const calls = []
  const backend = async (path, options) => {
    calls.push({ path, options })
    return Response.json({ data: movement })
  }
  const request = (body, origin = 'https://shop.example.test') =>
    new Request(`https://shop.example.test/api/v1/admin/products/${id}/stock-adjustments`, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  const body = { delta: -2, reason: 'Synthetic count', operationId }
  const success = await handleV1(
    request(body),
    ['admin', 'products', id, 'stock-adjustments'],
    backend,
  )
  assert.equal(success.status, 200)
  assert.deepEqual(stockAdjustmentResponse.parse(await success.json()).data, movement)
  assert.equal(calls[0].path, `/v1/admin/products/${id}/stock-adjustments`)
  assert.deepEqual(calls[0].options.body, body)
  assert.equal(
    (
      await handleV1(
        request({ ...body, delta: 0 }),
        ['admin', 'products', id, 'stock-adjustments'],
        backend,
      )
    ).status,
    400,
  )
  assert.equal(
    (
      await handleV1(
        request(body, 'https://other.example.test'),
        ['admin', 'products', id, 'stock-adjustments'],
        backend,
      )
    ).status,
    403,
  )
  assert.equal(calls.length, 1)
})
