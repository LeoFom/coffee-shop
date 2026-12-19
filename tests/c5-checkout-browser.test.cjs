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
  assert.match(process.env.DATABASE_URL ?? '', /@localhost:5432\/coffeo_c5$/)
  let browser
  let userId
  let productId
  try {
    const suffix = randomUUID().slice(0, 8)
    const user = await prisma.user.create({
      data: { email: `delivery-browser-${suffix}@example.test`, passwordHash: 'synthetic-hash' },
    })
    userId = user.id
    const product = await prisma.product.create({
      data: {
        name: `Synthetic delivery ${suffix}`,
        slug: `delivery-browser-${suffix}`,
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
    await page.goto('http://localhost:3000/shop')
    const add = await page.evaluate(async (id) => {
      const response = await fetch('/api/v1/cart/items', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ productId: id, quantity: 1, expectedRevision: 0 }),
      })
      return { status: response.status, body: await response.json() }
    }, productId)
    assert.equal(add.status, 201, JSON.stringify(add.body))
    await page.goto('http://localhost:3000/checkout')
    await page.getByRole('combobox', { name: 'Місто *' }).fill('Синтетичне')
    await page.getByRole('option', { name: /Синтетичне місто/ }).waitFor()
    await page.getByRole('combobox', { name: 'Місто *' }).press('ArrowDown')
    await page.getByRole('combobox', { name: 'Місто *' }).press('Enter')
    await page.getByRole('combobox', { name: 'Відділення *' }).click()
    await page.getByRole('option', { name: /Синтетичне відділення/ }).waitFor()
    await page.getByRole('combobox', { name: 'Відділення *' }).press('ArrowDown')
    await page.getByRole('combobox', { name: 'Відділення *' }).press('Enter')
    await page.getByLabel("Ім'я *").fill('Синтетичний')
    await page.getByLabel('Прізвище *').fill('Покупець')
    await page.getByLabel('Телефон *').fill('+380000000000')
    await page.getByTestId('checkout-quote').click()
    await page.getByTestId('checkout-submit').waitFor()
    await page.getByTestId('checkout-submit').click()
    await page.getByTestId('checkout-receipt').waitFor()
    const order = await prisma.order.findFirstOrThrow({
      where: { userId },
      include: { shippingAddress: true, payment: true },
    })
    assert.equal(order.shippingAddress.cityRef, 'synthetic-city')
    assert.equal(order.shippingAddress.warehouseRef, 'synthetic-warehouse')
    assert.equal(order.shippingAddress.deliveryChargeMode, 'recipient_pays_carrier')
    assert.equal(order.payment.method, 'Cash')
    assert.equal(order.payment.status, 'Pending')
    assert.equal(await prisma.order.count({ where: { userId } }), 1)
    process.stdout.write('C5 city → branch → quote → COD checkout PASS\n')
  } finally {
    await browser?.close()
    if (userId) {
      const orders = await prisma.order.findMany({ where: { userId }, select: { id: true } })
      for (const order of orders) {
        await prisma.checkoutRequest.deleteMany({ where: { orderId: order.id } })
        await prisma.orderEvent.deleteMany({ where: { orderId: order.id } })
        await prisma.stockMovement.deleteMany({ where: { orderId: order.id } })
        await prisma.order.delete({ where: { id: order.id } })
      }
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
