/* eslint-disable @typescript-eslint/no-require-imports -- CI-only integration runner. */
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { prisma } = require('../../api/dist/config/prisma')
const { productResponse } = require('../../api/dist/contracts/v1/schema')

async function main() {
  assert.equal(process.env.NODE_ENV, 'test', 'Only a disposable test database may be used')
  assert.match(process.env.DATABASE_URL ?? '', /@localhost:5432\/coffeo_c21$/)
  const id = randomUUID()
  try {
    await prisma.product.create({
      data: {
        id,
        slug: `c21-${id}`,
        name: 'Synthetic coffee',
        category: 'Coffee',
        price: '11.25',
        currency: 'UAH',
        stockQuantity: 0,
        coffeeDetails: { create: { coffeeType: 'Beans', roast: 'Medium', weightGrams: 250 } },
      },
    })
    const response = await fetch(`http://localhost:3000/api/v1/products/${id}`)
    const body = await response.text()
    assert.equal(response.status, 200, body)
    const parsed = productResponse.parse(JSON.parse(body))
    assert.equal(parsed.data.priceMinor, 1125)
    assert.equal(parsed.data.currency, 'UAH')
    assert.equal(parsed.data.revision, 0)
    assert.equal(parsed.data.availableForPurchase, false)
    assert.equal(parsed.data.coffeeDetails.roast, 'Medium')
    assert.equal(parsed.data.passwordHash, undefined)
    process.stdout.write('C2.1 API + BFF + PostgreSQL product DTO PASS\n')
  } finally {
    await prisma.product.deleteMany({ where: { id } })
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
