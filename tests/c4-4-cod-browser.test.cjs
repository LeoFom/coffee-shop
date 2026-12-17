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
  assert.match(process.env.DATABASE_URL ?? '', /@localhost:5432\/coffeo_c44$/)
  const userIds = []
  const orderIds = []
  let productId
  let browser
  const user = async (role) => {
    const row = await prisma.user.create({
      data: { email: `c43-${randomUUID()}@example.test`, passwordHash: 'synthetic-hash', role },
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
  const createOrder = async (buyer, product, tag) => {
    const updated = await prisma.product.update({
      where: { id: product.id },
      data: { stockQuantity: { decrement: 1 } },
    })
    const order = await prisma.order.create({
      data: {
        userId: buyer.id,
        orderNumber: `C43-${tag}-${randomUUID()}`,
        status: 'Pending',
        inventoryState: 'Reserved',
        email: 'synthetic-buyer@example.test',
        phone: '+380000000000',
        subtotalAmount: '23.49',
        totalAmount: '23.49',
        currency: 'UAH',
        items: {
          create: {
            productId: product.id,
            sourceProductId: product.id,
            productName: 'Synthetic manager coffee',
            productSlug: product.slug,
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
            deliveryMethod: 'np_warehouse',
            cityRef: 'synthetic-city',
            warehouseRef: 'synthetic-warehouse',
          },
        },
        payment: { create: { amount: '23.49', method: 'Cash', status: 'Pending' } },
      },
    })
    orderIds.push(order.id)
    await prisma.stockMovement.create({
      data: {
        productId: product.id,
        orderId: order.id,
        kind: 'Reserve',
        delta: -1,
        balanceAfter: updated.stockQuantity,
        movementKey: `reserve:${order.id}:${product.id}`,
      },
    })
    return order
  }
  try {
    const buyer = await user('Customer')
    const admin = await user('Admin')
    const product = await prisma.product.create({
      data: {
        slug: `c43-${randomUUID()}`,
        name: 'Synthetic manager coffee',
        category: 'Coffee',
        price: '23.49',
        currency: 'UAH',
        stockQuantity: 5,
      },
    })
    productId = product.id
    const shippingOrder = await createOrder(buyer.row, product, 'SHIP')
    const cancelOrder = await createOrder(buyer.row, product, 'CANCEL')
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] })

    const customerContext = await browser.newContext()
    await customerContext.addCookies([
      {
        url: 'http://localhost:3000',
        name: 'accessToken',
        value: buyer.access,
        httpOnly: true,
        sameSite: 'Lax',
      },
    ])
    const customerPage = await customerContext.newPage()
    await customerPage.goto('http://localhost:3000/admin/orders')
    await customerPage.waitForURL('**/dashboard')
    await customerContext.close()

    const context = await browser.newContext()
    await context.addCookies([
      {
        url: 'http://localhost:3000',
        name: 'accessToken',
        value: admin.access,
        httpOnly: true,
        sameSite: 'Lax',
      },
    ])
    const page = await context.newPage()
    await page.goto('http://localhost:3000/dashboard')
    await page.waitForURL('**/admin/orders')
    await page.getByRole('heading', { name: 'Замовлення' }).waitFor()
    await page.getByRole('link', { name: new RegExp(shippingOrder.orderNumber) }).waitFor()
    await page.getByRole('link', { name: new RegExp(cancelOrder.orderNumber) }).waitFor()
    await page.getByLabel('Номер').fill(shippingOrder.orderNumber)
    await page.getByRole('button', { name: 'Застосувати' }).click()
    await page.getByRole('link', { name: new RegExp(shippingOrder.orderNumber) }).waitFor()
    assert.equal(
      await page.getByRole('link', { name: new RegExp(cancelOrder.orderNumber) }).count(),
      0,
    )
    await page.getByRole('link', { name: new RegExp(shippingOrder.orderNumber) }).click()
    await page.getByRole('heading', { name: shippingOrder.orderNumber }).waitFor()
    await page.getByRole('button', { name: 'Прийняти в роботу' }).click()
    await page.locator('form button[type="submit"]').click()
    await page.getByText('Обробляється', { exact: true }).first().waitFor()
    await page.getByRole('button', { name: 'Позначити відправленим' }).click()
    await page.getByLabel('Номер експрес-накладної Нової пошти').fill('20450000000002')
    await page.locator('form button[type="submit"]').click()
    await page.getByText('Відправлено', { exact: true }).first().waitFor()
    await page.getByRole('button', { name: 'Позначити доставленим' }).click()
    await page.locator('form button[type="submit"]').click()
    await page.getByText('Доставлено', { exact: true }).first().waitFor()
    assert.equal(
      (await prisma.payment.findUniqueOrThrow({ where: { orderId: shippingOrder.id } })).status,
      'Pending',
    )
    assert.equal(await prisma.paymentEvent.count({ where: { orderId: shippingOrder.id } }), 0)
    await page.getByRole('button', { name: 'Підтвердити отримання оплати' }).click()
    await page.getByRole('checkbox', { name: /Підтверджую, що магазин фактично отримав/ }).check()
    await page.locator('form button[type="submit"]').click()
    await page.getByText('Отримання повної оплати підтверджено.').waitFor()
    await page.getByText('Оплачено', { exact: true }).waitFor()
    const paid = await prisma.payment.findUniqueOrThrow({ where: { orderId: shippingOrder.id } })
    assert.equal(paid.status, 'Paid')
    assert.ok(paid.paidAt)
    assert.equal(await prisma.paymentEvent.count({ where: { orderId: shippingOrder.id } }), 1)

    await page.goto(`http://localhost:3000/admin/orders/${cancelOrder.id}`)
    await page.getByRole('button', { name: 'Скасувати' }).click()
    await page.getByLabel('Причина скасування').fill('Synthetic customer request')
    await page.locator('form button[type="submit"]').click()
    await page.getByText('Скасовано', { exact: true }).first().waitFor()
    assert.equal(
      await prisma.stockMovement.count({ where: { orderId: cancelOrder.id, kind: 'Release' } }),
      1,
    )
    assert.equal(
      (await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stockQuantity,
      4,
    )
    assert.equal(await prisma.paymentEvent.count({ where: { orderId: cancelOrder.id } }), 0)
    await page.goto('http://localhost:3000/admin/orders')
    await page.getByText('23,49', { exact: false }).first().waitFor()
    await page.getByText('1 підтверджених оплат', { exact: false }).waitFor()
    process.stdout.write('C4.4 manager COD receipt and summary PASS\n')
  } finally {
    await browser?.close()
    if (orderIds.length) {
      await prisma.stockMovement.deleteMany({ where: { orderId: { in: orderIds } } })
      await prisma.paymentEvent.deleteMany({ where: { orderId: { in: orderIds } } })
      await prisma.orderEvent.deleteMany({ where: { orderId: { in: orderIds } } })
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } })
    }
    if (productId) await prisma.product.delete({ where: { id: productId } })
    if (userIds.length) await prisma.user.deleteMany({ where: { id: { in: userIds } } })
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
