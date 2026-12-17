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
  assert.match(process.env.DATABASE_URL ?? '', /@localhost:5432\/coffeo_c45$/)
  const userIds = []
  const orderIds = []
  let browser
  const user = async (role) => {
    const row = await prisma.user.create({
      data: { email: `c45-${randomUUID()}@example.test`, passwordHash: 'synthetic-hash', role },
    })
    userIds.push(row.id)
    const identity = newSessionIdentity()
    const refresh = mintRefresh({
      userId: row.id,
      sid: identity.sid,
      jti: identity.jti,
      issuedAt: identity.issuedAt,
      expiresAt: identity.expiresAt,
      keyId: signingKeyId,
    })
    await prisma.session.create({
      data: {
        id: identity.sid,
        userId: row.id,
        refreshToken: hashToken(refresh),
        currentJti: identity.jti,
        currentIssuedAt: new Date(identity.issuedAt * 1000),
        expiresAt: new Date(identity.expiresAt * 1000),
        signingKeyId,
      },
    })
    return { row, access: mintAccess(row, identity.sid) }
  }
  const contextFor = async (access) => {
    const context = await browser.newContext()
    if (access)
      await context.addCookies([
        {
          url: 'http://localhost:3000',
          name: 'accessToken',
          value: access,
          httpOnly: true,
          sameSite: 'Lax',
        },
      ])
    return context
  }
  try {
    const owner = await user('Customer')
    const stranger = await user('Customer')
    const admin = await user('Admin')
    const recent = await prisma.order.create({
      data: {
        userId: owner.row.id,
        orderNumber: `C45-RECENT-${randomUUID()}`,
        status: 'Shipped',
        inventoryState: 'Committed',
        revision: 2,
        email: 'synthetic-owner@example.test',
        placedAt: new Date('2026-01-03T12:00:00.000Z'),
        subtotalAmount: '23.49',
        totalAmount: '23.49',
        currency: 'UAH',
        items: {
          create: {
            productName: 'Synthetic order snapshot',
            productSlug: 'synthetic-order-snapshot',
            category: 'Coffee',
            unitPrice: '23.49',
            quantity: 1,
          },
        },
        shippingAddress: {
          create: {
            firstName: 'Synthetic',
            lastName: 'Buyer',
            country: 'UA',
            city: 'Synthetic city',
            addressLine1: 'Synthetic warehouse',
            trackingNumber: '20450000000005',
          },
        },
        payment: { create: { amount: '23.49', method: 'Cash', status: 'Pending' } },
      },
    })
    orderIds.push(recent.id)
    await prisma.orderEvent.createMany({
      data: [
        {
          orderId: recent.id,
          actorId: admin.row.id,
          action: 'accept',
          fromStatus: 'Pending',
          toStatus: 'Processing',
          operationId: randomUUID(),
          actionHash: 'a'.repeat(64),
          reason: 'Private manager note must not appear in customer history',
        },
        {
          orderId: recent.id,
          actorId: admin.row.id,
          action: 'ship',
          fromStatus: 'Processing',
          toStatus: 'Shipped',
          operationId: randomUUID(),
          actionHash: 'b'.repeat(64),
        },
      ],
    })
    const old = await prisma.order.create({
      data: {
        userId: owner.row.id,
        orderNumber: `C45-OLD-${randomUUID()}`,
        status: 'Pending',
        email: 'synthetic-owner@example.test',
        placedAt: new Date('2026-01-01T12:00:00.000Z'),
        subtotalAmount: '12.34',
        totalAmount: '12.34',
        currency: 'USD',
        items: {
          create: {
            productName: 'Synthetic legacy snapshot',
            productSlug: 'synthetic-legacy-snapshot',
            category: 'Coffee',
            unitPrice: '12.34',
            quantity: 1,
          },
        },
      },
    })
    orderIds.push(old.id)
    const foreign = await prisma.order.create({
      data: {
        userId: stranger.row.id,
        orderNumber: `C45-FOREIGN-${randomUUID()}`,
        status: 'Pending',
        email: 'synthetic-stranger@example.test',
        subtotalAmount: '99.00',
        totalAmount: '99.00',
        currency: 'UAH',
      },
    })
    orderIds.push(foreign.id)
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] })

    const guestContext = await contextFor(null)
    const guestPage = await guestContext.newPage()
    await guestPage.goto(`http://localhost:3000/orders/${recent.id}`)
    await guestPage.waitForURL('**/auth/login')
    await guestContext.close()

    const strangerContext = await contextFor(stranger.access)
    const strangerPage = await strangerContext.newPage()
    const foreignRead = await strangerPage.goto(`http://localhost:3000/orders/${recent.id}`)
    assert.equal(foreignRead.status(), 404)
    await strangerContext.close()

    const ownerContext = await contextFor(owner.access)
    const page = await ownerContext.newPage()
    await page.goto('http://localhost:3000/orders')
    await page.getByRole('heading', { name: 'Мої замовлення' }).waitFor()
    await page.getByRole('link', { name: new RegExp(recent.orderNumber) }).waitFor()
    await page.getByRole('link', { name: new RegExp(old.orderNumber) }).waitFor()
    assert.equal(await page.getByRole('link', { name: new RegExp(foreign.orderNumber) }).count(), 0)
    await page.getByRole('link', { name: new RegExp(recent.orderNumber) }).click()
    await page.getByRole('heading', { name: `Замовлення ${recent.orderNumber}` }).waitFor()
    await page.getByText('Synthetic order snapshot').waitFor()
    await page.getByText('20450000000005').waitFor()
    await page.getByText('Відправлено', { exact: true }).first().waitFor()
    await page.getByText('Очікує оплати', { exact: true }).waitFor()
    assert.equal(await page.getByText('Private manager note', { exact: false }).count(), 0)

    const adminContext = await contextFor(admin.access)
    const adminPage = await adminContext.newPage()
    await adminPage.goto('http://localhost:3000/shop')
    const action = async (body) =>
      adminPage.evaluate(
        async ({ id, payload }) => {
          const response = await fetch(`/api/v1/admin/orders/${id}/actions`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload),
          })
          return { status: response.status, body: await response.json() }
        },
        { id: recent.id, payload: body },
      )
    const delivered = await action({
      action: 'deliver',
      operationId: randomUUID(),
      expectedRevision: 2,
    })
    assert.equal(delivered.status, 200, JSON.stringify(delivered.body))
    await page.reload()
    await page.getByText('Доставку завершено').waitFor()
    await page
      .getByText('Доставка завершена, але отримання коштів магазином ще не підтверджено.')
      .waitFor()
    const paid = await action({
      action: 'confirmCodPayment',
      operationId: randomUUID(),
      expectedRevision: 3,
      amountMinor: 2349,
    })
    assert.equal(paid.status, 200, JSON.stringify(paid.body))
    await page.reload()
    await page.getByText('Підтверджено отримання оплати').waitFor()
    await page.getByText('Оплачено', { exact: true }).waitFor()
    assert.equal(await page.getByText('Private manager note', { exact: false }).count(), 0)
    await page.goto(`http://localhost:3000/orders/${old.id}`)
    await page.getByText('Synthetic legacy snapshot').waitFor()
    await page.getByText(/12,34/).first().waitFor()
    await page.goto('http://localhost:3000/orders?page=bad')
    await page.getByRole('alert').getByText('Невірний номер сторінки.', { exact: false }).waitFor()
    await adminContext.close()
    await ownerContext.close()
    process.stdout.write('C4.5 customer list, detail, privacy and timeline PASS\n')
  } finally {
    await browser?.close()
    if (orderIds.length) {
      await prisma.paymentEvent.deleteMany({ where: { orderId: { in: orderIds } } })
      await prisma.orderEvent.deleteMany({ where: { orderId: { in: orderIds } } })
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } })
    }
    if (userIds.length) await prisma.user.deleteMany({ where: { id: { in: userIds } } })
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
