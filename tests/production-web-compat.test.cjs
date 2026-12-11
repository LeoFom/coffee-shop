/* eslint-disable @typescript-eslint/no-require-imports -- Isolated CI compatibility probe. */
/* Probe the deployed web commit against the candidate API on disposable CI PostgreSQL. */
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { prisma } = require('../../api/dist/config/prisma')

const api = 'http://127.0.0.1:3001'
const oldWeb = 'http://localhost:3002'

async function request(url, method, body, cookie) {
  return fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(url.startsWith(oldWeb) && !['GET', 'HEAD'].includes(method) ? { origin: oldWeb } : {}),
      ...(cookie ? { cookie } : {}),
      ...(url.startsWith(api) ? { 'x-coffeo-api-key': process.env.INTERNAL_API_KEY } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    redirect: 'manual',
  })
}

async function main() {
  assert.equal(process.env.NODE_ENV, 'test')
  assert.match(process.env.DATABASE_URL ?? '', /@localhost:5432\/coffeo_c35$/)
  const email = `compat-${randomUUID()}@example.test`
  const password = 'Synthetic-test-password-123'
  try {
    const registration = await request(`${api}/auth/register`, 'POST', { email, password })
    assert.equal(registration.status, 201)

    const login = await request(`${oldWeb}/api/auth/log-in`, 'POST', { email, password })
    if (login.status !== 200) {
      const body = await login
        .clone()
        .json()
        .catch(() => ({}))
      console.log('Legacy login diagnostic', {
        status: login.status,
        reason: body.message === 'Invalid request origin' ? 'origin_mismatch' : 'other',
      })
    }
    assert.equal(login.status, 200)
    const cookie = login.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ')
    assert.match(cookie, /accessToken=/)

    const me = await request(`${oldWeb}/api/auth/me`, 'GET', undefined, cookie)
    assert.equal(me.status, 200)
    const cartRead = await request(`${oldWeb}/api/cart`, 'GET', undefined, cookie)
    assert.equal(cartRead.status, 200)

    const itemId = randomUUID()
    const add = await request(
      `${oldWeb}/api/cart`,
      'POST',
      { productId: randomUUID(), quantity: 1, priceAtAdding: '1.00' },
      cookie,
    )
    const change = await request(`${oldWeb}/api/cart/${itemId}`, 'PATCH', { quantity: 2 }, cookie)
    const remove = await request(`${oldWeb}/api/cart/${itemId}`, 'DELETE', undefined, cookie)
    const checkout = await request(
      `${oldWeb}/api/orders`,
      'POST',
      {
        contact: {
          firstName: 'Synthetic',
          lastName: 'Fixture',
          phone: '+380000000000',
          email,
        },
        delivery: { method: 'courier', address: 'Synthetic test address' },
        payment: { method: 'cash_on_delivery' },
      },
      cookie,
    )
    assert.deepEqual(
      [add.status, change.status, remove.status, checkout.status],
      [410, 410, 410, 501],
    )
    assert.equal(await prisma.order.count({ where: { user: { email } } }), 0)
    console.log('Production web compatibility: auth/read PASS; cart writes 410, checkout 501')
  } finally {
    await prisma.user.deleteMany({ where: { email } })
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
