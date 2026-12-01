/* eslint-disable @typescript-eslint/no-require-imports -- CI-only integration runner. */
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { prisma } = require('../../api/dist/config/prisma')
const { productsResponse } = require('../../api/dist/contracts/v1/schema')
const {
  mintAccess,
  mintRefresh,
  newSessionIdentity,
  signingKeyId,
} = require('../../api/dist/modules/auth/session-tokens')
const { hashToken } = require('../../api/dist/utils/hash-token')

async function main() {
  assert.equal(process.env.NODE_ENV, 'test')
  assert.match(process.env.DATABASE_URL ?? '', /@localhost:5432\/coffeo_c23$/)
  const suffix = randomUUID().slice(0, 8)
  const ids = []
  let userId
  try {
    const admin = await prisma.user.create({
      data: {
        email: `c23-stack-${randomUUID()}@example.test`,
        passwordHash: 'synthetic-hash',
        role: 'Admin',
      },
    })
    userId = admin.id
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
    const cookie = `accessToken=${mintAccess(admin, identity.sid)}`
    const add = async (label, category, price, isActive, stockQuantity) => {
      const product = await prisma.product.create({
        data: {
          slug: `c23-${label.toLowerCase()}-${suffix}`,
          name: `C23 ${label} ${suffix}`,
          category,
          price,
          currency: 'UAH',
          isActive,
          stockQuantity,
          ...(category === 'Coffee'
            ? { coffeeDetails: { create: { coffeeType: 'Beans', roast: 'Medium' } } }
            : {}),
        },
      })
      ids.push(product.id)
      return product
    }
    const active = await add('Visible', 'Coffee', '11.25', true, 0)
    const archived = await add('Archived', 'Coffee', '12.00', false, 5)
    await add('Equipment', 'Equipment', '5.00', true, 3)
    const base = 'http://localhost:3000'
    const publicResponse = await fetch(
      `${base}/api/v1/products?q=C23%20&category=Coffee&pageSize=1`,
    )
    assert.equal(publicResponse.status, 200)
    const publicData = productsResponse.parse(await publicResponse.json())
    assert.equal(publicData.page.total, 1)
    assert.equal(publicData.data[0].id, active.id)
    assert.equal(publicData.data[0].availableForPurchase, false)
    const shop = await fetch(`${base}/shop?q=C23%20&category=Coffee&pageSize=1`)
    const shopHtml = await shop.text()
    assert.equal(shop.status, 200, shopHtml.slice(0, 500))
    assert.match(shopHtml, /C23 Visible/)
    assert.match(shopHtml, /Out of stock/)
    assert.doesNotMatch(shopHtml, /C23 Archived/)
    const detail = await fetch(`${base}/shop/${active.slug}`)
    assert.equal(detail.status, 200)
    assert.match(await detail.text(), /Out of stock/)
    const archivedApi = await fetch(`${base}/api/v1/products/slug/${archived.slug}`)
    assert.equal(archivedApi.status, 404)
    const archivedPage = await fetch(`${base}/shop/${archived.slug}`)
    const archivedHtml = await archivedPage.text()
    assert.match(archivedHtml, /Product not found/)
    assert.match(archivedHtml, /noindex/)
    assert.doesNotMatch(archivedHtml, /C23 Archived/)
    const anonymous = await fetch(`${base}/api/v1/admin/products`)
    assert.equal(anonymous.status, 401)
    const adminResponse = await fetch(`${base}/api/v1/admin/products?q=C23%20&status=inactive`, {
      headers: { cookie },
    })
    assert.equal(adminResponse.status, 200)
    const adminData = productsResponse.parse(await adminResponse.json())
    assert.deepEqual(
      adminData.data.map((product) => product.id),
      [archived.id],
    )
    process.stdout.write('C2.3 shop + BFF + API + PostgreSQL visibility and filters PASS\n')
  } finally {
    await prisma.product.deleteMany({ where: { id: { in: ids } } })
    if (userId) await prisma.user.deleteMany({ where: { id: userId } })
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
