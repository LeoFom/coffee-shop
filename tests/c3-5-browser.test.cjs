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
  assert.match(process.env.DATABASE_URL ?? '', /@localhost:5432\/coffeo_c35$/)
  let browser
  let userId
  let productId
  const orderIds = []
  try {
    const user = await prisma.user.create({
      data: {
        email: `history-browser-${randomUUID()}@example.test`,
        passwordHash: 'synthetic-hash',
      },
    })
    userId = user.id
    const identity = newSessionIdentity()
    const refresh = mintRefresh({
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
        refreshToken: hashToken(refresh),
        currentJti: identity.jti,
        currentIssuedAt: new Date(identity.issuedAt * 1000),
        expiresAt: new Date(identity.expiresAt * 1000),
        signingKeyId,
      },
    })
    for (const fixture of [
      { currency: 'USD', amount: '23.49', state: 'LegacyUntracked', number: 'LEGACY' },
      { currency: 'UAH', amount: '12.34', state: 'Reserved', number: 'MODERN' },
    ]) {
      const row = await prisma.order.create({
        data: {
          userId,
          orderNumber: `${fixture.number}-${randomUUID()}`,
          inventoryState: fixture.state,
          email: user.email,
          subtotalAmount: fixture.amount,
          shippingAmount: '0.00',
          discountAmount: '0.00',
          totalAmount: fixture.amount,
          currency: fixture.currency,
          items: {
            create: {
              productName: `Synthetic ${fixture.number}`,
              productSlug: `synthetic-${fixture.number.toLowerCase()}`,
              category: 'Coffee',
              unitPrice: fixture.amount,
              discountPercent: '0.00',
              quantity: 1,
            },
          },
        },
      })
      orderIds.push(row.id)
    }
    const suffix = randomUUID().slice(0, 8)
    const productSlug = `staging-cart-${suffix}`
    const productDescription = `Synthetic product description ${suffix}`
    const product = await prisma.product.create({
      data: {
        name: `Synthetic staging coffee ${suffix}`,
        slug: productSlug,
        description: productDescription,
        category: 'Coffee',
        price: '12.34',
        currency: 'UAH',
        stockQuantity: 2,
        isActive: true,
      },
    })
    productId = product.id
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] })
    const guestContext = await browser.newContext()
    const guestPage = await guestContext.newPage()
    await guestPage.goto(`http://localhost:3000/shop/${productSlug}`)
    await guestPage.getByRole('button', { name: 'Add to Cart' }).click()
    await guestPage.waitForURL('**/auth/login')
    await guestContext.close()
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
    await page.goto('http://localhost:3000/orders')
    await page.getByText('Synthetic LEGACY').waitFor()
    await page.getByText('Synthetic MODERN').waitFor()
    const text = await page.locator('body').innerText()
    assert.match(text, /23[,.]49\s*(?:\$|USD)/)
    assert.match(text, /12[,.]34\s*(?:₴|UAH)/)
    assert.equal(await prisma.order.count({ where: { userId } }), 2)
    await page.goto('http://localhost:3000/dashboard')
    await page.getByRole('heading', { name: 'Мій кабінет' }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Products' }).count(), 0)
    assert.equal(await page.getByRole('button', { name: 'Customers' }).count(), 0)
    assert.equal(await page.getByRole('button', { name: 'Analytics' }).count(), 0)
    assert.equal(await page.getByText('Total Spent').count(), 0)
    const dashboardText = await page.locator('body').innerText()
    assert.match(dashboardText, /23[,.]49\s*(?:\$|USD)/)
    assert.match(dashboardText, /12[,.]34\s*(?:₴|UAH|грн)/)
    await page.goto('http://localhost:3000/dashboard?tab=orders')
    await page.getByRole('button', { name: 'Orders' }).waitFor()
    await page.getByText('Synthetic MODERN').waitFor()
    await page.goto(`http://localhost:3000/shop/${productSlug}`)
    await page.getByText(productDescription).waitFor()
    await page.getByRole('button', { name: 'Add to Cart' }).click()
    await page.locator('#cart').click()
    await page.getByRole('link', { name: 'Тестове оформлення' }).click()
    await page.getByRole('heading', { name: 'Оформлення замовлення' }).waitFor()
    process.stdout.write(
      'C3.5 order history, customer dashboard, guest login routing, product description and staging cart navigation PASS\n',
    )
  } finally {
    await browser?.close()
    if (orderIds.length) await prisma.order.deleteMany({ where: { id: { in: orderIds } } })
    if (userId) await prisma.cartItem.deleteMany({ where: { userId } })
    if (productId) await prisma.product.deleteMany({ where: { id: productId } })
    if (userId) await prisma.user.deleteMany({ where: { id: userId } })
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
