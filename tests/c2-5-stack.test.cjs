/* eslint-disable @typescript-eslint/no-require-imports -- Isolated CI integration runner. */
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { prisma } = require('../../api/dist/config/prisma')
const { productResponse, stockAdjustmentResponse } = require('../../api/dist/contracts/v1/schema')
const {
  mintAccess,
  mintRefresh,
  newSessionIdentity,
  signingKeyId,
} = require('../../api/dist/modules/auth/session-tokens')
const { hashToken } = require('../../api/dist/utils/hash-token')

async function main() {
  assert.equal(process.env.NODE_ENV, 'test')
  assert.match(process.env.DATABASE_URL ?? '', /@localhost:5432\/coffeo_c25$/)
  let userId
  let productId
  const note = `synthetic-c25-${randomUUID().slice(0, 8)}`
  try {
    const admin = await prisma.user.create({
      data: {
        email: `c25-${randomUUID()}@example.test`,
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
    const base = 'http://localhost:3000'
    const request = (method, path, payload) =>
      fetch(`${base}/api/v1${path}`, {
        method,
        headers: { origin: base, 'content-type': 'application/json', cookie },
        body: JSON.stringify(payload),
      })
    const input = {
      name: `Synthetic C25 ${note}`,
      sku: `C25-${note.slice(-8)}`,
      category: 'Coffee',
      priceMinor: 34567,
      currency: 'UAH',
      isActive: true,
      initialStockQuantity: 3,
      imageUrl: null,
      coffeeDetails: {
        coffeeType: 'Beans',
        roast: 'Medium',
        weightGrams: 250,
        flavorNotes: [note],
      },
    }
    const created = await request('POST', '/admin/products', input)
    assert.equal(created.status, 201, await created.clone().text())
    const first = productResponse.parse(await created.json()).data
    productId = first.id
    assert.equal(first.stockQuantity, 3)
    assert.equal(first.coffeeDetails.weightGrams, 250)
    assert.equal(await prisma.stockMovement.count({ where: { productId } }), 1)

    const adminPage = await fetch(`${base}/dashboard/products?q=${encodeURIComponent(note)}`, {
      headers: { cookie },
    })
    assert.equal(adminPage.status, 200)
    const html = await adminPage.text()
    assert.match(html, /Synthetic C25/)
    assert.match(html, /No photo|Photo coming soon/)

    const operationId = randomUUID()
    const adjust = { delta: -3, reason: 'Synthetic stock count', operationId }
    const movementResponse = await request(
      'POST',
      `/admin/products/${productId}/stock-adjustments`,
      adjust,
    )
    assert.equal(movementResponse.status, 200, await movementResponse.clone().text())
    const movement = stockAdjustmentResponse.parse(await movementResponse.json()).data
    assert.equal(movement.balanceAfter, 0)
    const replay = await request('POST', `/admin/products/${productId}/stock-adjustments`, adjust)
    assert.equal(replay.status, 200)
    assert.equal((await replay.json()).data.id, movement.id)

    const changed = await request('PATCH', `/admin/products/${productId}`, {
      expectedRevision: 1,
      coffeeDetails: { roast: 'Dark' },
    })
    assert.equal(changed.status, 200, await changed.clone().text())
    const second = productResponse.parse(await changed.json()).data
    assert.equal(second.coffeeDetails.roast, 'Dark')
    assert.equal(second.stockQuantity, 0)
    assert.equal(second.revision, 2)
    const shop = await fetch(`${base}/shop?q=${encodeURIComponent(note)}`)
    assert.match(await shop.text(), /Out of stock/)

    const archived = await request('PATCH', `/admin/products/${productId}`, {
      expectedRevision: 2,
      isActive: false,
    })
    assert.equal(archived.status, 200, await archived.clone().text())
    assert.equal((await fetch(`${base}/api/v1/products/slug/${first.slug}`)).status, 404)
    const archivedAdmin = await fetch(
      `${base}/dashboard/products?q=${encodeURIComponent(note)}&status=inactive`,
      { headers: { cookie } },
    )
    assert.match(await archivedAdmin.text(), /Synthetic C25/)
    assert.equal(await prisma.stockMovement.count({ where: { productId } }), 2)
    process.stdout.write('C2.5 admin page + BFF + API + PostgreSQL flow PASS\n')
  } finally {
    if (productId) {
      await prisma.stockMovement.deleteMany({ where: { productId } })
      await prisma.product.deleteMany({ where: { id: productId } })
    }
    await prisma.flavorNote.deleteMany({ where: { name: note } })
    if (userId) await prisma.user.deleteMany({ where: { id: userId } })
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
