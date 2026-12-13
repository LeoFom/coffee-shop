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
  assert.match(process.env.DATABASE_URL ?? '', /@localhost:5432\/coffeo_c41$/)
  const userIds = []
  const orderIds = []
  let browser
  const makeUser = async (role = 'Customer') => {
    const user = await prisma.user.create({
      data: {
        email: `c41-browser-${randomUUID()}@example.test`,
        passwordHash: 'synthetic-hash',
        role,
      },
    })
    userIds.push(user.id)
    const identity = newSessionIdentity()
    const refresh = mintRefresh({
      userId: user.id,
      sid: identity.sid,
      jti: identity.jti,
      issuedAt: identity.issuedAt,
      expiresAt: identity.expiresAt,
      keyId: signingKeyId,
    })
    await prisma.session.create({
      data: {
        id: identity.sid,
        userId: user.id,
        refreshToken: hashToken(refresh),
        currentJti: identity.jti,
        currentIssuedAt: new Date(identity.issuedAt * 1000),
        expiresAt: new Date(identity.expiresAt * 1000),
        signingKeyId,
      },
    })
    return { user, access: mintAccess(user, identity.sid) }
  }
  const makeOrder = async (userId, suffix, placedAt, currency) => {
    const row = await prisma.order.create({
      data: {
        userId,
        orderNumber: `C41-${suffix}-${randomUUID()}`,
        placedAt: new Date(placedAt),
        status: 'Pending',
        email: 'synthetic-buyer@example.test',
        subtotalAmount: '23.49',
        shippingAmount: '0.00',
        discountAmount: '0.00',
        totalAmount: '23.49',
        currency,
        items: {
          create: {
            productName: `Synthetic ${suffix}`,
            productSlug: `synthetic-${suffix.toLowerCase()}`,
            category: 'Coffee',
            unitPrice: '23.49',
            discountPercent: '0.00',
            quantity: 1,
          },
        },
      },
    })
    orderIds.push(row.id)
    return row
  }
  try {
    const owner = await makeUser()
    const stranger = await makeUser()
    const admin = await makeUser('Admin')
    const old = await makeOrder(owner.user.id, 'OLD', '2026-01-01T12:00:00.000Z', 'USD')
    const recent = await makeOrder(owner.user.id, 'RECENT', '2026-01-03T12:00:00.000Z', 'UAH')
    await makeOrder(stranger.user.id, 'OTHER', '2026-01-02T12:00:00.000Z', 'UAH')
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] })
    const request = async (access, path, method = 'GET', body) => {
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
      const page = await context.newPage()
      await page.goto('http://localhost:3000/shop')
      const result = await page.evaluate(
        async ({ url, method, body }) => {
          const response = await fetch(url, {
            method,
            ...(body === undefined
              ? {}
              : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
          })
          return { status: response.status, body: await response.json() }
        },
        { url: path, method, body },
      )
      await context.close()
      return result
    }
    const get = (access, path) => request(access, path)
    assert.equal((await get(null, '/api/v1/orders')).status, 401)
    const list = await get(owner.access, '/api/v1/orders?pageSize=1')
    assert.equal(list.status, 200, JSON.stringify(list.body))
    assert.deepEqual(list.body.page, { number: 1, size: 1, total: 2 })
    assert.equal(list.body.data[0].id, recent.id)
    assert.equal(list.body.data[0].currency, 'UAH')
    assert.equal((await get(owner.access, `/api/v1/orders/${old.id}`)).body.data.currency, 'USD')
    assert.equal((await get(stranger.access, `/api/v1/orders/${recent.id}`)).status, 404)
    assert.equal((await get(owner.access, '/api/v1/admin/orders')).status, 403)
    const adminList = await get(
      admin.access,
      `/api/v1/admin/orders?number=${encodeURIComponent(recent.orderNumber)}&dateFrom=2026-01-03`,
    )
    assert.equal(adminList.status, 200, JSON.stringify(adminList.body))
    assert.equal(adminList.body.page.total, 1)
    assert.equal(adminList.body.data[0].id, recent.id)
    const detail = await get(admin.access, `/api/v1/admin/orders/${recent.id}`)
    assert.equal(detail.status, 200, JSON.stringify(detail.body))
    assert.equal(detail.body.data.totalMinor, 2349)
    assert.equal(detail.body.data.contact.email, 'synthetic-buyer@example.test')
    assert.equal('userId' in detail.body.data, false)
    assert.equal((await get(admin.access, '/api/v1/admin/orders?dateFrom=bad')).status, 400)
    const action = {
      action: 'cancel',
      operationId: randomUUID(),
      expectedRevision: 0,
      reason: 'Synthetic legacy cancellation',
    }
    const actionPath = `/api/v1/admin/orders/${old.id}/actions`
    assert.equal((await request(owner.access, actionPath, 'POST', action)).status, 403)
    const cancelled = await request(admin.access, actionPath, 'POST', action)
    assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body))
    assert.equal(cancelled.body.data.inventoryState, 'LegacyUntracked')
    assert.equal((await request(admin.access, actionPath, 'POST', action)).body.replayed, true)
    assert.equal(
      await prisma.stockMovement.count({ where: { orderId: old.id, kind: 'Release' } }),
      0,
    )
    process.stdout.write('C4.2 browser → BFF → API order reads and transition PASS\n')
  } finally {
    await browser?.close()
    if (orderIds.length) {
      await prisma.stockMovement.deleteMany({ where: { orderId: { in: orderIds } } })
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
