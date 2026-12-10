/* eslint-disable @typescript-eslint/no-require-imports -- Isolated CI browser smoke. */
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { chromium } = require('playwright-core')
const { prisma } = require('../../api/dist/config/prisma')
const { quoteDTO } = require('../../api/dist/contracts/v1/schema')
const {
  mintAccess,
  mintRefresh,
  newSessionIdentity,
  signingKeyId,
} = require('../../api/dist/modules/auth/session-tokens')
const { hashToken } = require('../../api/dist/utils/hash-token')

async function main() {
  assert.equal(process.env.NODE_ENV, 'test')
  assert.match(process.env.DATABASE_URL ?? '', /@localhost:5432\/coffeo_c32$/)
  const suffix = randomUUID().slice(0, 8)
  const base = 'http://localhost:3000'
  let browser
  let userId
  let productId
  try {
    const user = await prisma.user.create({
      data: { email: `quote-browser-${randomUUID()}@example.test`, passwordHash: 'synthetic-hash' },
    })
    userId = user.id
    const product = await prisma.product.create({
      data: {
        name: `Synthetic quote ${suffix}`,
        slug: `quote-browser-${suffix}`,
        category: 'Coffee',
        price: '12.34',
        currency: 'UAH',
        stockQuantity: 5,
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
        url: base,
        name: 'accessToken',
        value: mintAccess(user, identity.sid),
        httpOnly: true,
        sameSite: 'Lax',
      },
    ])
    const page = await context.newPage()
    page.setDefaultTimeout(20000)
    await page.goto(`${base}/shop?q=${suffix}`)
    const result = await page.evaluate(async (id) => {
      const request = async (path, body) => {
        const response = await fetch(path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(body),
        })
        return { status: response.status, data: await response.json() }
      }
      const add = await request('/api/v1/cart/items', {
        productId: id,
        quantity: 2,
        expectedRevision: 0,
      })
      const rejected = await request('/api/v1/checkout/quotes', {
        cartRevision: 1,
        delivery: {
          method: 'np_warehouse',
          cityRef: 'synthetic-city',
          warehouseRef: 'synthetic-warehouse',
        },
        totalMinor: 1,
      })
      const quote = await request('/api/v1/checkout/quotes', {
        cartRevision: 1,
        delivery: {
          method: 'np_warehouse',
          cityRef: 'synthetic-city',
          warehouseRef: 'synthetic-warehouse',
        },
      })
      return { add, rejected, quote }
    }, productId)
    assert.equal(result.add.status, 201, JSON.stringify(result.add.data))
    assert.equal(result.rejected.status, 400)
    assert.equal(result.quote.status, 201, JSON.stringify(result.quote.data))
    const quote = quoteDTO.parse(result.quote.data)
    assert.equal(quote.subtotalMinor, 2468)
    assert.equal(quote.discountMinor, 0)
    assert.equal(quote.totalMinor, 2468)
    assert.equal(quote.deliveryChargeMode, 'recipient_pays_carrier')
    assert.equal(quote.carrierEstimateMinor, null)
    assert.equal(await prisma.checkoutQuote.count({ where: { userId } }), 1)
    assert.equal((await prisma.product.findUnique({ where: { id: productId } })).stockQuantity, 5)
    process.stdout.write('C3.2 browser → BFF → API → PostgreSQL quote flow PASS\n')
  } finally {
    await browser?.close()
    if (userId) await prisma.user.deleteMany({ where: { id: userId } })
    if (productId) await prisma.product.deleteMany({ where: { id: productId } })
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
