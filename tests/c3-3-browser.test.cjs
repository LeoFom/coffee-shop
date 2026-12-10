/* eslint-disable @typescript-eslint/no-require-imports -- Isolated CI browser flow. */
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { chromium } = require('playwright-core')
const { prisma } = require('../../api/dist/config/prisma')
const { checkoutReceiptDTO } = require('../../api/dist/contracts/v1/schema')
const {
  mintAccess,
  mintRefresh,
  newSessionIdentity,
  signingKeyId,
} = require('../../api/dist/modules/auth/session-tokens')
const { hashToken } = require('../../api/dist/utils/hash-token')

async function main() {
  assert.equal(process.env.NODE_ENV, 'test')
  assert.match(process.env.DATABASE_URL ?? '', /@localhost:5432\/coffeo_c33$/)
  let browser
  let userId
  let productId
  let orderId
  try {
    const suffix = randomUUID().slice(0, 8)
    const user = await prisma.user.create({
      data: { email: `checkout-browser-${suffix}@example.test`, passwordHash: 'synthetic-hash' },
    })
    userId = user.id
    const product = await prisma.product.create({
      data: {
        name: `Synthetic checkout ${suffix}`,
        slug: `checkout-browser-${suffix}`,
        category: 'Coffee',
        price: '12.34',
        currency: 'UAH',
        stockQuantity: 2,
        isActive: true,
      },
    })
    productId = product.id
    const identity = newSessionIdentity()
    const refreshToken = mintRefresh({
      userId,
      sid: identity.sid,
      jti: identity.jti,
      issuedAt: identity.issuedAt,
      expiresAt: identity.expiresAt,
      keyId: signingKeyId,
    })
    await prisma.session.create({
      data: {
        id: identity.sid,
        userId,
        refreshToken: hashToken(refreshToken),
        currentJti: identity.jti,
        currentIssuedAt: new Date(identity.issuedAt * 1000),
        expiresAt: new Date(identity.expiresAt * 1000),
        signingKeyId,
      },
    })
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] })
    const context = await browser.newContext()
    await context.addCookies([
      {
        url: 'http://localhost:3000',
        name: 'accessToken',
        value: mintAccess(user, identity.sid),
        httpOnly: true,
        sameSite: 'Lax',
      },
    ])
    const page = await context.newPage()
    page.setDefaultTimeout(20000)
    await page.goto(`http://localhost:3000/shop?q=${suffix}`)
    const result = await page.evaluate(async (id) => {
      const post = async (path, body, key) => {
        const response = await fetch(path, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(key ? { 'idempotency-key': key } : {}),
          },
          credentials: 'include',
          body: JSON.stringify(body),
        })
        return {
          status: response.status,
          replayed: response.headers.get('idempotency-replayed'),
          data: await response.json(),
        }
      }
      const delivery = {
        method: 'np_warehouse',
        cityRef: 'synthetic-city',
        warehouseRef: 'synthetic-warehouse',
      }
      const add = await post('/api/v1/cart/items', {
        productId: id,
        quantity: 1,
        expectedRevision: 0,
      })
      const quote = await post('/api/v1/checkout/quotes', { cartRevision: 1, delivery })
      const key = crypto.randomUUID()
      const payload = {
        quoteId: quote.data.id,
        contact: { firstName: 'Synthetic', lastName: 'Buyer', phone: '+380000000000' },
        delivery,
        paymentMethod: 'cash_on_delivery',
      }
      const created = await post('/api/v1/orders', payload, key)
      const replayed = await post('/api/v1/orders', payload, key)
      const lookupResponse = await fetch(`/api/v1/checkout/requests/${key}`, {
        credentials: 'include',
      })
      const lookup = { status: lookupResponse.status, data: await lookupResponse.json() }
      return { add, quote, created, replayed, lookup }
    }, productId)
    assert.equal(result.add.status, 201, JSON.stringify(result.add.data))
    assert.equal(result.quote.status, 201, JSON.stringify(result.quote.data))
    assert.equal(result.created.status, 201, JSON.stringify(result.created.data))
    assert.equal(result.replayed.status, 200, JSON.stringify(result.replayed.data))
    assert.equal(result.replayed.replayed, 'true')
    assert.equal(result.lookup.status, 200, JSON.stringify(result.lookup.data))
    const receipt = checkoutReceiptDTO.parse(result.created.data)
    assert.deepEqual(result.replayed.data, receipt)
    assert.deepEqual(result.lookup.data, receipt)
    assert.equal(receipt.totalMinor, 1234)
    orderId = receipt.orderId
    assert.equal(
      (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stockQuantity,
      1,
    )
    assert.equal(await prisma.order.count({ where: { userId } }), 1)
    assert.equal(await prisma.stockMovement.count({ where: { orderId, kind: 'Reserve' } }), 1)
    assert.equal(await prisma.checkoutRequest.count({ where: { orderId } }), 1)
    assert.equal(await prisma.orderEvent.count({ where: { orderId, action: 'created' } }), 1)
    process.stdout.write('C3.3 browser → BFF → API → PostgreSQL checkout flow PASS\n')
  } finally {
    await browser?.close()
    if (orderId) {
      await prisma.checkoutRequest.deleteMany({ where: { orderId } })
      await prisma.orderEvent.deleteMany({ where: { orderId } })
      await prisma.stockMovement.deleteMany({ where: { orderId } })
      await prisma.order.deleteMany({ where: { id: orderId } })
    }
    if (userId) await prisma.user.deleteMany({ where: { id: userId } })
    if (productId) await prisma.product.deleteMany({ where: { id: productId } })
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
