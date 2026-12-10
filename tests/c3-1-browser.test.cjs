/* eslint-disable @typescript-eslint/no-require-imports -- Isolated CI browser smoke. */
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
  assert.match(process.env.DATABASE_URL ?? '', /@localhost:5432\/coffeo_c31$/)
  const suffix = randomUUID().slice(0, 8)
  const name = `Synthetic cart ${suffix}`
  const base = 'http://localhost:3000'
  let browser
  let userId
  let productId
  try {
    const user = await prisma.user.create({
      data: { email: `cart-${randomUUID()}@example.test`, passwordHash: 'synthetic-hash' },
    })
    userId = user.id
    const product = await prisma.product.create({
      data: {
        name,
        slug: `cart-${suffix}`,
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
    const card = page.locator('a.group').filter({ hasText: name })
    await card.getByRole('button', { name: 'Add to cart' }).click()
    await page.waitForFunction(() =>
      document.querySelector('#cart')?.parentElement?.textContent?.includes('1'),
    )
    await page.locator('#cart').click()
    await page.getByText(name).last().waitFor()
    assert.equal((await prisma.cart.findUnique({ where: { userId } })).revision, 1)
    await page.getByRole('button', { name: '+', exact: true }).click()
    await page.waitForFunction(() =>
      document.querySelector('#cart')?.parentElement?.textContent?.includes('2'),
    )
    assert.equal((await prisma.cartItem.findFirst({ where: { userId } })).quantity, 2)
    await page.reload()
    await page.locator('#cart').click()
    await page.getByText(name).last().waitFor()
    await page.getByRole('button', { name: 'Remove' }).click()
    await page.getByText('Your cart is empty.').waitFor()
    assert.equal(await prisma.cartItem.count({ where: { userId } }), 0)
    assert.equal((await prisma.cart.findUnique({ where: { userId } })).revision, 3)
    process.stdout.write('C3.1 browser → BFF → API → PostgreSQL cart flow PASS\n')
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
