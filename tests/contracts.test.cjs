/* eslint-disable @typescript-eslint/no-require-imports -- Node test loader compiles the shared TypeScript schema. */
const assert = require('node:assert/strict')
const { createHash, randomUUID } = require('node:crypto')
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
  productResponse,
  productsResponse,
  apiError,
  productCreateInput,
  productPatchInput,
} = require('../lib/contracts/v1/schema.ts')
const { averageCatalogPrice } = require('../lib/products/average-price.ts')
const { parseListQuery, listHref } = require('../lib/products/list-query.ts')
const productId = randomUUID()
const product = {
  id: productId,
  slug: 'fixture',
  sku: null,
  name: 'Fixture coffee',
  description: null,
  imageUrl: null,
  category: 'Coffee',
  priceMinor: 1234,
  currency: 'USD',
  memberDiscountPercent: '0.00',
  stockQuantity: 1,
  isActive: true,
  availableForPurchase: true,
  revision: 0,
  coffeeDetails: null,
  createdAt: '2026-11-25T00:00:00.000Z',
  updatedAt: '2026-11-25T00:00:00.000Z',
}

test('v1 generated schema validates fixtures and rejects extra fields', () => {
  assert.equal(productResponse.safeParse({ data: product }).success, true)
  assert.equal(
    productsResponse.safeParse({ data: [product], page: { number: 1, size: 20, total: 1 } })
      .success,
    true,
  )
  assert.equal(
    productResponse.safeParse({ data: { ...product, userId: randomUUID() } }).success,
    false,
  )
  assert.equal(
    productResponse.safeParse({ data: { ...product, priceMinor: 12.34 } }).success,
    false,
  )
  assert.equal(
    apiError.safeParse({
      error: { code: 'X', message: 'x', fieldErrors: {}, requestId: 'request' },
    }).success,
    true,
  )
})

test('catalog average handles decimal JSON, mixed currencies and empty data', () => {
  assert.equal(averageCatalogPrice([]), '—')
  assert.equal(
    averageCatalogPrice([
      { price: '12.34', currency: 'UAH' },
      { price: '12.35', currency: 'UAH' },
    ]).includes('12,35'),
    true,
  )
  assert.equal(
    averageCatalogPrice([
      { price: '12.34', currency: 'UAH' },
      { price: '4.00', currency: 'USD' },
    ]),
    'Mixed currencies',
  )
  assert.equal(averageCatalogPrice([{ price: 'invalid', currency: 'UAH' }]), '—')
})

test('v1 BFF accepts only known routes, normalized queries and strict writes', async () => {
  const calls = []
  const backend = async (path, options) => {
    calls.push({ path, options })
    return Response.json({ data: [product], page: { number: 1, size: 20, total: 1 } })
  }
  const get = (path) => new Request(`https://shop.example.test${path}`)
  const catalog = await handleV1(get('/api/v1/products?category=Coffee'), ['products'], backend)
  assert.equal(catalog.status, 200)
  assert.equal(catalog.headers.get('cache-control'), 'no-store')
  assert.match(calls[0].path, /^\/v1\/products\?/)
  assert.equal(
    (await handleV1(get('/api/v1/products?role=Admin'), ['products'], backend)).status,
    400,
  )
  assert.equal(
    (await handleV1(get('/api/v1/products?category=Coffee&category=Coffee'), ['products'], backend))
      .status,
    400,
  )
  assert.equal((await handleV1(get('/api/v1/unknown'), ['unknown'], backend)).status, 404)
  assert.equal(calls.length, 1)
  const patch = (body) =>
    new Request('https://shop.example.test/api/v1/profile/me', {
      method: 'PATCH',
      headers: { origin: 'https://shop.example.test', 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  assert.equal(
    (await handleV1(patch({ phone: null, userId: randomUUID() }), ['profile', 'me'], backend))
      .status,
    400,
  )
  assert.equal(
    (await handleV1(patch({ phone: null }), ['profile', 'me'], backend)).status,
    502,
    'Malformed upstream profile is rejected',
  )
  assert.equal(calls.length, 2)
  assert.equal(calls[1].options.body.phone, null)
  const crossOrigin = new Request('https://shop.example.test/api/v1/profile/me', {
    method: 'PATCH',
    headers: { origin: 'https://evil.example.test', 'content-type': 'application/json' },
    body: '{}',
  })
  assert.equal((await handleV1(crossOrigin, ['profile', 'me'], backend)).status, 403)
})

test('C4.1 order reads validate queries, detail IDs, and upstream DTOs', async () => {
  const id = randomUUID()
  const summary = {
    id,
    orderNumber: 'SYN-1',
    status: 'Pending',
    revision: 0,
    currency: 'UAH',
    totalMinor: 2349,
    itemCount: 1,
    paymentStatus: 'Pending',
    placedAt: '2026-01-03T12:00:00.000Z',
  }
  const detail = {
    ...summary,
    subtotalMinor: 2349,
    shippingMinor: 0,
    discountMinor: 0,
    items: [
      {
        id: randomUUID(),
        productName: 'Synthetic coffee',
        productSlug: 'synthetic-coffee',
        sku: null,
        weightGrams: null,
        quantity: 1,
        unitPriceMinor: 2349,
        discountPercent: '0.00',
        currency: 'UAH',
      },
    ],
    contact: { email: 'synthetic@example.test', phone: null },
    delivery: null,
    payment: { method: 'Cash', status: 'Pending', amountMinor: 2349, paidAt: null },
    events: [],
  }
  const calls = []
  const backend = async (path) => {
    calls.push(path)
    return Response.json(
      path.endsWith(`/${id}`)
        ? { data: detail }
        : { data: [summary], page: { number: 1, size: 20, total: 1 } },
    )
  }
  const request = (path) => new Request(`https://shop.example.test${path}`)
  const ownList = await handleV1(request('/api/v1/orders'), ['orders'], backend)
  assert.equal(ownList.status, 200)
  assert.equal(calls[0], '/v1/orders?page=1&pageSize=20')
  const adminList = await handleV1(
    request('/api/v1/admin/orders?status=Pending&dateFrom=2026-01-01'),
    ['admin', 'orders'],
    backend,
  )
  assert.equal(adminList.status, 200)
  assert.match(calls[1], /^\/v1\/admin\/orders\?/)
  assert.match(calls[1], /status=Pending/)
  assert.equal(
    (await handleV1(request(`/api/v1/orders/${id}`), ['orders', id], backend)).status,
    200,
  )
  assert.equal(
    (await handleV1(request(`/api/v1/admin/orders/${id}`), ['admin', 'orders', id], backend))
      .status,
    200,
  )
  const validCalls = calls.length
  assert.equal(
    (await handleV1(request('/api/v1/orders?status=Pending'), ['orders'], backend)).status,
    400,
  )
  assert.equal(
    (
      await handleV1(
        request('/api/v1/admin/orders?dateFrom=2026-01-03&dateTo=2026-01-01'),
        ['admin', 'orders'],
        backend,
      )
    ).status,
    400,
  )
  assert.equal(
    (await handleV1(request('/api/v1/orders?limit=999'), ['orders'], backend)).status,
    400,
  )
  assert.equal(
    (await handleV1(request('/api/v1/orders/invalid'), ['orders', 'invalid'], backend)).status,
    400,
  )
  assert.equal(calls.length, validCalls)
  const bad = await handleV1(request('/api/v1/orders'), ['orders'], async () =>
    Response.json({
      data: [{ ...summary, userId: randomUUID() }],
      page: { number: 1, size: 20, total: 1 },
    }),
  )
  assert.equal(bad.status, 502)
})

test('C4.2 BFF accepts only typed admin order actions and validates result', async () => {
  const id = randomUUID()
  const operationId = randomUUID()
  const origin = 'https://shop.example.test'
  const calls = []
  const backend = async (path, options) => {
    calls.push({ path, options })
    return Response.json({
      data: {
        orderId: id,
        eventId: randomUUID(),
        status: 'Cancelled',
        revision: 1,
        inventoryState: 'Released',
        trackingNumber: null,
      },
      replayed: false,
    })
  }
  const post = (body, headers = { origin }) =>
    new Request(`${origin}/api/v1/admin/orders/${id}/actions`, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  const input = { action: 'cancel', operationId, expectedRevision: 0, reason: 'Synthetic reason' }
  assert.equal(
    (
      await handleV1(
        post({ ...input, status: 'Paid' }),
        ['admin', 'orders', id, 'actions'],
        backend,
      )
    ).status,
    400,
  )
  assert.equal(
    (
      await handleV1(
        post({ ...input, trackingNumber: '20450000000001' }),
        ['admin', 'orders', id, 'actions'],
        backend,
      )
    ).status,
    400,
  )
  assert.equal(
    (
      await handleV1(
        post(input, { origin: 'https://other.example.test' }),
        ['admin', 'orders', id, 'actions'],
        backend,
      )
    ).status,
    403,
  )
  const result = await handleV1(post(input), ['admin', 'orders', id, 'actions'], backend)
  assert.equal(result.status, 200)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].path, `/v1/admin/orders/${id}/actions`)
  assert.deepEqual(calls[0].options.body, input)
})

test('C4.4 BFF validates COD receipt action and summary', async () => {
  const id = randomUUID()
  const origin = 'https://shop.example.test'
  const calls = []
  const backend = async (path, options) => {
    calls.push({ path, options })
    return path.endsWith('/summary')
      ? Response.json({ data: { currency: 'UAH', count: 1, totalMinor: '2349' } })
      : Response.json({
          data: {
            orderId: id,
            eventId: randomUUID(),
            status: 'Delivered',
            revision: 4,
            inventoryState: 'Committed',
            trackingNumber: '20450000000002',
          },
          replayed: false,
        })
  }
  const action = (body) =>
    handleV1(
      new Request(`${origin}/api/v1/admin/orders/${id}/actions`, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
      ['admin', 'orders', id, 'actions'],
      backend,
    )
  const input = {
    action: 'confirmCodPayment',
    operationId: randomUUID(),
    expectedRevision: 3,
    amountMinor: 2349,
  }
  assert.equal((await action({ ...input, amountMinor: undefined })).status, 400)
  assert.equal((await action({ ...input, amountMinor: 23.49 })).status, 400)
  assert.equal((await action({ ...input, paymentStatus: 'Paid' })).status, 400)
  assert.equal((await action(input)).status, 200)
  assert.deepEqual(calls[0].options.body, input)
  const summary = await handleV1(
    new Request(`${origin}/api/v1/admin/cod-receipts/summary`),
    ['admin', 'cod-receipts', 'summary'],
    backend,
  )
  assert.equal(summary.status, 200)
  assert.equal((await summary.json()).data.totalMinor, '2349')
  assert.equal(calls[1].path, '/v1/admin/cod-receipts/summary')
  assert.equal(
    (
      await handleV1(
        new Request(`${origin}/api/v1/admin/cod-receipts/summary?currency=USD`),
        ['admin', 'cod-receipts', 'summary'],
        backend,
      )
    ).status,
    400,
  )
})

test('C3.1 BFF keeps cart revision and rejects browser-priced writes', async () => {
  const itemId = randomUUID()
  const cart = {
    id: randomUUID(),
    revision: 1,
    currency: 'UAH',
    items: [
      {
        id: itemId,
        productId,
        quantity: 1,
        unitPriceMinor: 1234,
        currency: 'UAH',
        product: { ...product, currency: 'UAH' },
      },
    ],
    subtotalMinor: 1234,
  }
  const calls = []
  const backend = async (path, options) => {
    calls.push({ path, options })
    return Response.json(cart)
  }
  const origin = 'https://shop.example.test'
  const request = (path, method = 'GET', body) =>
    new Request(`${origin}${path}`, {
      method,
      ...(method === 'GET'
        ? {}
        : { headers: { origin }, ...(body ? { body: JSON.stringify(body) } : {}) }),
    })
  assert.equal((await handleV1(request('/api/v1/cart'), ['cart'], backend)).status, 200)
  assert.equal(
    (
      await handleV1(
        request('/api/v1/cart/items', 'POST', {
          productId,
          quantity: 1,
          expectedRevision: 1,
          priceMinor: 1,
        }),
        ['cart', 'items'],
        backend,
      )
    ).status,
    400,
  )
  assert.equal(calls.length, 1)
  const add = await handleV1(
    request('/api/v1/cart/items', 'POST', {
      productId,
      quantity: 1,
      expectedRevision: 1,
    }),
    ['cart', 'items'],
    backend,
  )
  assert.equal(add.status, 200)
  assert.equal(calls[1].options.body.expectedRevision, 1)
  const patch = await handleV1(
    request(`/api/v1/cart/items/${itemId}`, 'PATCH', {
      quantity: 2,
      expectedRevision: 1,
    }),
    ['cart', 'items', itemId],
    backend,
  )
  assert.equal(patch.status, 200)
  const remove = await handleV1(
    request(`/api/v1/cart/items/${itemId}?expectedRevision=1`, 'DELETE'),
    ['cart', 'items', itemId],
    backend,
  )
  assert.equal(remove.status, 200)
  assert.equal(calls[3].path, `/v1/cart/items/${itemId}?expectedRevision=1`)
})

test('C3.2 BFF forwards only strict quote references and validates the receipt', async () => {
  const origin = 'https://shop.example.test'
  const delivery = {
    method: 'np_warehouse',
    cityRef: 'synthetic-city',
    warehouseRef: 'synthetic-warehouse',
  }
  const input = { cartRevision: 2, delivery }
  const quote = {
    id: randomUUID(),
    cartId: randomUUID(),
    cartRevision: 2,
    currency: 'UAH',
    items: [
      {
        productId,
        productName: 'Fixture coffee',
        productSlug: 'fixture',
        sku: null,
        quantity: 1,
        unitPriceMinor: 1234,
        lineTotalMinor: 1234,
        currency: 'UAH',
      },
    ],
    delivery: { ...delivery, cityLabel: 'Synthetic city', warehouseLabel: 'Synthetic warehouse' },
    subtotalMinor: 1234,
    discountMinor: 0,
    shippingMinor: 0,
    totalMinor: 1234,
    deliveryChargeMode: 'recipient_pays_carrier',
    carrierEstimateMinor: null,
    expiresAt: '2026-12-11T00:00:00.000Z',
  }
  const calls = []
  const backend = async (path, options) => {
    calls.push({ path, options })
    return Response.json(quote, { status: 201 })
  }
  const request = (body) =>
    new Request(`${origin}/api/v1/checkout/quotes`, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  const invalid = await handleV1(
    request({ ...input, totalMinor: 1 }),
    ['checkout', 'quotes'],
    backend,
  )
  assert.equal(invalid.status, 400)
  assert.equal(calls.length, 0)
  const accepted = await handleV1(request(input), ['checkout', 'quotes'], backend)
  assert.equal(accepted.status, 201)
  assert.equal((await accepted.json()).deliveryChargeMode, 'recipient_pays_carrier')
  assert.equal(calls[0].path, '/v1/checkout/quotes')
  assert.deepEqual(calls[0].options.body, input)
  const malformed = await handleV1(request(input), ['checkout', 'quotes'], async () =>
    Response.json({ ...quote, totalMinor: '1234' }, { status: 201 }),
  )
  assert.equal(malformed.status, 502)
})

test('v1 BFF preserves structured API errors and cookie rotation', async () => {
  const request = new Request('https://shop.example.test/api/v1/profile/me')
  const errorBody = {
    error: {
      code: 'UNAUTHORIZED',
      message: 'Unauthorized',
      fieldErrors: {},
      requestId: 'api-request',
    },
  }
  const backend = async () =>
    Response.json(errorBody, {
      status: 401,
      headers: { 'set-cookie': 'accessToken=new; HttpOnly; Path=/', 'retry-after': '7' },
    })
  const response = await handleV1(request, ['profile', 'me'], backend)
  assert.equal(response.status, 401)
  assert.deepEqual(await response.json(), errorBody)
  assert.match(response.headers.get('set-cookie'), /accessToken=new/)
  assert.equal(response.headers.get('retry-after'), '7')
  const unavailable = await handleV1(request, ['profile', 'me'], async () => {
    throw Error('offline')
  })
  assert.equal(unavailable.status, 503)
  assert.equal(apiError.safeParse(await unavailable.json()).success, true)
})

test('C2.2 BFF validates admin product create and revision-aware patch', async () => {
  const calls = []
  const backend = async (path, options) => {
    calls.push({ path, options })
    return Response.json(
      { data: { ...product, currency: 'UAH' } },
      { status: options.method === 'POST' ? 201 : 200 },
    )
  }
  const createBody = {
    name: 'Synthetic coffee',
    category: 'Coffee',
    priceMinor: 1234,
    currency: 'UAH',
    isActive: true,
    coffeeDetails: { coffeeType: 'Beans', flavorNotes: ['floral'] },
  }
  const request = (method, segments, body) =>
    new Request(`https://shop.example.test/api/v1/${segments.join('/')}`, {
      method,
      headers: { origin: 'https://shop.example.test', 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  assert.equal(productCreateInput.safeParse(createBody).success, true)
  assert.equal(productPatchInput.safeParse({ expectedRevision: 0, name: 'Changed' }).success, true)
  const created = await handleV1(
    request('POST', ['admin', 'products'], createBody),
    ['admin', 'products'],
    backend,
  )
  assert.equal(created.status, 201)
  assert.equal(calls[0].path, '/v1/admin/products')
  assert.equal(calls[0].options.body.priceMinor, 1234)
  const invalid = await handleV1(
    request('POST', ['admin', 'products'], { ...createBody, stockQuantity: 8 }),
    ['admin', 'products'],
    backend,
  )
  assert.equal(invalid.status, 400)
  assert.equal(calls.length, 1)
  const changed = await handleV1(
    request('PATCH', ['admin', 'products', productId], { expectedRevision: 0, name: 'Changed' }),
    ['admin', 'products', productId],
    backend,
  )
  assert.equal(changed.status, 200)
  assert.equal(calls[1].path, `/v1/admin/products/${productId}`)
  const invalidPatch = await handleV1(
    request('PATCH', ['admin', 'products', productId], { expectedRevision: 0, stockQuantity: 5 }),
    ['admin', 'products', productId],
    backend,
  )
  assert.equal(invalidPatch.status, 400)
  assert.equal(calls.length, 2)
})

test('C2.3 list URLs preserve filters and BFF scopes admin queries', async () => {
  const query = parseListQuery({
    q: 'synthetic',
    category: 'Coffee',
    roast: '',
    sort: 'price_asc',
    page: '2',
  })
  assert.equal(query.category, 'Coffee')
  assert.equal(query.roast, undefined)
  assert.equal(query.page, 2)
  assert.match(listHref('/shop', query, 3), /category=Coffee/)
  assert.match(listHref('/shop', query, 3), /page=3/)
  assert.equal(parseListQuery({ category: ['Coffee', 'Equipment'] }), null)
  assert.equal(parseListQuery({ status: 'all' }), null)
  assert.equal(parseListQuery({ pageSize: '51' }), null)
  const admin = parseListQuery({ status: 'inactive', sort: 'oldest' }, true)
  assert.equal(admin.status, 'inactive')
  const calls = []
  const backend = async (path) => {
    calls.push(path)
    return Response.json({ data: [product], page: { number: 1, size: 20, total: 1 } })
  }
  const get = (path) => new Request(`https://shop.example.test${path}`)
  const result = await handleV1(
    get('/api/v1/admin/products?status=inactive'),
    ['admin', 'products'],
    backend,
  )
  assert.equal(result.status, 200)
  assert.match(calls[0], /^\/v1\/admin\/products\?/)
  assert.match(calls[0], /status=inactive/)
  assert.equal(
    (await handleV1(get('/api/v1/products?status=all'), ['products'], backend)).status,
    400,
  )
  assert.equal(
    (
      await handleV1(
        get('/api/v1/admin/products?status=all&status=active'),
        ['admin', 'products'],
        backend,
      )
    ).status,
    400,
  )
  assert.equal(calls.length, 1)
})

test('v1 source copy matches pinned checksum', () => {
  const lock = JSON.parse(fs.readFileSync('lib/contracts/v1/contract-lock.json', 'utf8'))
  const source = fs.readFileSync('lib/contracts/v1/schema.ts')
  assert.equal(createHash('sha256').update(source).digest('hex'), lock.sourceSha256)
  assert.match(lock.apiCommit, /^[a-f0-9]{40}$/)
})
