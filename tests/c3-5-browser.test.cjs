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
    await page.goto('http://localhost:3000/orders')
    await page.getByText('Synthetic LEGACY').waitFor()
    await page.getByText('Synthetic MODERN').waitFor()
    const text = await page.locator('body').innerText()
    assert.match(text, /23[,.]49\s*(?:\$|USD)/)
    assert.match(text, /12[,.]34\s*(?:₴|UAH)/)
    assert.equal(await prisma.order.count({ where: { userId } }), 2)
    process.stdout.write('C3.5 mixed USD and UAH order history through browser → BFF → API PASS\n')
  } finally {
    await browser?.close()
    if (orderIds.length) await prisma.order.deleteMany({ where: { id: { in: orderIds } } })
    if (userId) await prisma.user.deleteMany({ where: { id: userId } })
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
