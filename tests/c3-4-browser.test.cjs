/* eslint-disable @typescript-eslint/no-require-imports -- Isolated CI browser flow. */
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { chromium } = require('playwright-core')
const { prisma } = require('../../api/dist/config/prisma')
const {
  mintAccess,
  mintRefresh,
  newSessionIdentity,
  signingKeyId,
} = require('../../api/dist/modules/auth/session-tokens')
const { hashToken } = require('../../api/dist/utils/hash-token')

async function main() {
  assert.equal(process.env.NODE_ENV, 'test')
  assert.match(process.env.DATABASE_URL ?? '', /@localhost:5432\/coffeo_c34$/)
  let browser
  let userId
  let productId
  try {
    const suffix = randomUUID().slice(0, 8)
    const user = await prisma.user.create({
      data: { email: `checkout-retry-${suffix}@example.test`, passwordHash: 'synthetic-hash' },
    })
    userId = user.id
    const product = await prisma.product.create({
      data: {
        name: `Synthetic retry ${suffix}`,
        slug: `checkout-retry-${suffix}`,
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
    const cart = await prisma.cart.create({ data: { userId } })
    await prisma.cartItem.create({
      data: { userId, productId, quantity: 1, priceAtAdding: '12.34', currency: 'UAH' },
    })
    await prisma.cart.update({ where: { id: cart.id }, data: { revision: 1 } })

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
    const orderPattern = '**/api/v1/orders'
    const lookupPattern = '**/api/v1/checkout/requests/**'
    let orderCalls = 0
    let lookupCalls = 0
    await page.route(orderPattern, async (route) => {
      orderCalls += 1
      if (orderCalls === 1) {
        await route.fetch()
        await route.abort('failed')
      } else await route.continue()
    })
    await page.route(lookupPattern, async (route) => {
      lookupCalls += 1
      if (lookupCalls === 1)
        await route.fulfill({ status: 503, contentType: 'application/json', body: '{}' })
      else await route.continue()
    })
    await page.goto('http://localhost:3000/checkout')
    await page.locator('[data-testid="checkout-quote"]').waitFor()
    await page.locator('input[type="text"]').nth(0).fill('Synthetic')
    await page.locator('input[type="text"]').nth(1).fill('Buyer')
    await page.locator('input[type="tel"]').fill('+380000000000')
    await page.locator('[data-testid="checkout-quote"]').click()
    await page.locator('[data-testid="checkout-submit"]').waitFor()
    await page.evaluate(() => {
      const button = document.querySelector('[data-testid="checkout-submit"]')
      button.click()
      button.click()
    })
    await page.locator('[data-testid="checkout-retry-same"]').waitFor()
    assert.equal(orderCalls, 1, 'double click must submit only once')
    const stored = await page.evaluate((id) => {
      const raw = sessionStorage.getItem(`coffeo:checkout:v1:${id}`)
      return raw ? JSON.parse(raw) : null
    }, userId)
    assert.deepEqual(Object.keys(stored).sort(), ['key', 'quoteId', 'version'])
    assert.equal(typeof stored.key, 'string')
    await page.reload()
    await page.locator('[data-testid="checkout-receipt"]').waitFor()
    assert.equal(await prisma.order.count({ where: { userId } }), 1)
    assert.equal(
      (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stockQuantity,
      1,
    )
    assert.equal(
      await page.evaluate((id) => sessionStorage.getItem(`coffeo:checkout:v1:${id}`), userId),
      null,
    )

    await page.unroute(orderPattern)
    await page.unroute(lookupPattern)
    const cartAfter = await prisma.cart.findUniqueOrThrow({ where: { userId } })
    await prisma.cartItem.create({
      data: { userId, productId, quantity: 1, priceAtAdding: '12.34', currency: 'UAH' },
    })
    await prisma.cart.update({ where: { id: cartAfter.id }, data: { revision: { increment: 1 } } })
    let retryCalls = 0
    await page.route(orderPattern, async (route) => {
      retryCalls += 1
      if (retryCalls === 1) await route.abort('failed')
      else await route.continue()
    })
    await page.reload()
    await page.locator('[data-testid="checkout-quote"]').waitFor()
    await page.locator('input[type="text"]').nth(0).fill('Synthetic')
    await page.locator('input[type="text"]').nth(1).fill('Buyer')
    await page.locator('input[type="tel"]').fill('+380000000000')
    await page.locator('[data-testid="checkout-quote"]').click()
    await page.locator('[data-testid="checkout-submit"]').click()
    await page.locator('[data-testid="checkout-retry-same"]').waitFor()
    await page.locator('[data-testid="checkout-retry-same"]').click()
    await page.locator('[data-testid="checkout-receipt"]').waitFor()
    assert.equal(retryCalls, 2)
    assert.equal(await prisma.order.count({ where: { userId } }), 2)
    assert.equal(
      (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stockQuantity,
      0,
    )
    process.stdout.write(
      'C3.4 lost response, reload recovery, double click and same-key retry PASS\n',
    )
  } finally {
    await browser?.close()
    if (userId) {
      const orders = await prisma.order.findMany({ where: { userId }, select: { id: true } })
      const orderIds = orders.map((order) => order.id)
      await prisma.checkoutRequest.deleteMany({ where: { userId } })
      await prisma.orderEvent.deleteMany({ where: { orderId: { in: orderIds } } })
      await prisma.stockMovement.deleteMany({ where: { orderId: { in: orderIds } } })
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } })
      await prisma.user.deleteMany({ where: { id: userId } })
    }
    if (productId) await prisma.product.deleteMany({ where: { id: productId } })
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
