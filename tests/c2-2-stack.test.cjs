/* eslint-disable @typescript-eslint/no-require-imports -- CI-only integration runner. */
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { prisma } = require('../../api/dist/config/prisma')
const { productResponse } = require('../../api/dist/contracts/v1/schema')
const {
  mintAccess,
  mintRefresh,
  newSessionIdentity,
  signingKeyId,
} = require('../../api/dist/modules/auth/session-tokens')
const { hashToken } = require('../../api/dist/utils/hash-token')

async function main() {
  assert.equal(process.env.NODE_ENV, 'test')
  assert.match(process.env.DATABASE_URL ?? '', /@localhost:5432\/coffeo_c22$/)
  const suffix = randomUUID().slice(0, 8)
  let userId
  let productId
  try {
    const user = await prisma.user.create({
      data: {
        email: `c22-stack-${randomUUID()}@example.test`,
        passwordHash: 'synthetic-hash',
        role: 'Admin',
      },
    })
    userId = user.id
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
    const accessToken = mintAccess(user, identity.sid)
    const request = (method, path, payload) =>
      fetch(`http://localhost:3000/api/v1${path}`, {
        method,
        headers: {
          origin: 'http://localhost:3000',
          'content-type': 'application/json',
          cookie: `accessToken=${accessToken}`,
        },
        body: JSON.stringify(payload),
      })
    const input = {
      name: 'Synthetic stack coffee',
      sku: `STACK-${suffix}`,
      category: 'Coffee',
      priceMinor: 12345,
      currency: 'UAH',
      isActive: true,
      coffeeDetails: {
        coffeeType: 'Beans',
        roast: 'Medium',
        flavorNotes: [`stack-note-${suffix}`],
      },
    }
    const created = await request('POST', '/admin/products', input)
    const createdText = await created.text()
    assert.equal(created.status, 201, createdText)
    const first = productResponse.parse(JSON.parse(createdText)).data
    productId = first.id
    assert.equal(first.priceMinor, 12345)
    assert.equal(first.coffeeDetails.roast, 'Medium')
    const changed = await request('PATCH', `/admin/products/${productId}`, {
      expectedRevision: 0,
      coffeeDetails: { roast: 'Dark' },
    })
    const changedText = await changed.text()
    assert.equal(changed.status, 200, changedText)
    const second = productResponse.parse(JSON.parse(changedText)).data
    assert.equal(second.revision, 1)
    assert.equal(second.coffeeDetails.roast, 'Dark')
    const stale = await request('PATCH', `/admin/products/${productId}`, {
      expectedRevision: 0,
      name: 'Stale update',
    })
    assert.equal(stale.status, 409)
    assert.equal((await stale.json()).error.code, 'REVISION_CONFLICT')
    process.stdout.write('C2.2 browser-facing BFF + API + PostgreSQL write PASS\n')
  } finally {
    if (productId) await prisma.product.deleteMany({ where: { id: productId } })
    await prisma.flavorNote.deleteMany({ where: { name: `stack-note-${suffix}` } })
    if (userId) await prisma.user.deleteMany({ where: { id: userId } })
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
