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
  assert.match(process.env.DATABASE_URL ?? '', /@localhost:5432\/coffeo_c25$/)
  const suffix = randomUUID().slice(0, 8)
  const sku = `BROWSER-${suffix.toUpperCase()}`
  const name = `Synthetic browser ${suffix}`
  const note = `synthetic-browser-note-${suffix}`
  const base = 'http://localhost:3000'
  let browser
  let userId
  let productId
  try {
    const user = await prisma.user.create({
      data: {
        email: `browser-${randomUUID()}@example.test`,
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
    await page.goto(`${base}/dashboard/products?q=${encodeURIComponent(suffix)}`)
    await page.getByRole('button', { name: '+ Add Product' }).click()
    const editor = page.getByRole('dialog', { name: 'Create product' })
    await editor.getByLabel('Name').fill(name)
    await editor.getByLabel('SKU').fill(sku)
    await editor.getByLabel('Price, UAH').fill('345.67')
    await editor.getByLabel('Initial stock, units').fill('3')
    await editor.locator('select[name="roast"]').selectOption('Medium')
    await editor.getByLabel('Weight, grams').fill('250')
    await editor.getByLabel('Flavor notes, comma separated').fill(note)
    await editor.getByRole('button', { name: 'Save product' }).click()
    await editor.waitFor({ state: 'hidden' })
    let row = page.getByRole('row', { name: new RegExp(name) })
    await row.waitFor()
    const created = await prisma.product.findUniqueOrThrow({
      where: { sku },
      include: { coffeeDetails: true },
    })
    productId = created.id
    assert.equal(created.stockQuantity, 3)
    assert.equal(created.coffeeDetails.roast, 'Medium')

    await page.reload()
    row = page.getByRole('row', { name: new RegExp(name) })
    await row.waitFor()
    await row.getByRole('button', { name: 'Edit' }).click()
    const edit = page.getByRole('dialog', { name: 'Edit product' })
    await edit.getByLabel('Price, UAH').fill('399.50')
    await edit.locator('select[name="roast"]').selectOption('Dark')
    await edit.getByRole('button', { name: 'Save product' }).click()
    await edit.waitFor({ state: 'hidden' })
    await page.reload()
    row = page.getByRole('row', { name: new RegExp(name) })
    await row.getByText('Dark', { exact: false }).waitFor()
    const updated = await prisma.product.findUniqueOrThrow({
      where: { id: productId },
      include: { coffeeDetails: true },
    })
    assert.equal(Number(updated.price), 399.5)
    assert.equal(updated.coffeeDetails.roast, 'Dark')

    await row.getByRole('button', { name: 'Adjust stock' }).click()
    const stock = page.getByRole('dialog', { name: 'Adjust stock' })
    await stock.getByLabel(/Change in units/).fill('-3')
    await stock.getByLabel('Reason').fill('Synthetic browser recount')
    await stock.getByRole('button', { name: 'Apply adjustment' }).click()
    await stock.waitFor({ state: 'hidden' })
    await page.reload()
    row = page.getByRole('row', { name: new RegExp(name) })
    assert.equal((await row.locator('td').nth(3).textContent()).trim(), '0')
    assert.equal(await prisma.stockMovement.count({ where: { productId } }), 2)

    page.once('dialog', (dialog) => dialog.accept())
    await row.getByRole('button', { name: 'Archive' }).click()
    await page
      .getByRole('row', { name: new RegExp(name) })
      .getByText('Archived')
      .waitFor()
    const archived = await prisma.product.findUniqueOrThrow({ where: { id: productId } })
    assert.equal(archived.isActive, false)
    assert.equal(
      (await page.request.get(`${base}/api/v1/products/slug/${archived.slug}`)).status(),
      404,
    )
    assert.equal(await prisma.stockMovement.count({ where: { productId } }), 2)
    process.stdout.write('C2.5 browser create/reload/edit/stock/archive PASS\n')
  } finally {
    if (browser) await browser.close()
    if (!productId) productId = (await prisma.product.findUnique({ where: { sku } }))?.id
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
