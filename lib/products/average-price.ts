type PricedProduct = { price: unknown; currency?: unknown }

export function averageCatalogPrice(products: readonly PricedProduct[]): string {
  if (products.length === 0) return '—'
  let currency: string | null = null
  let sumMinor = BigInt(0)
  for (const product of products) {
    if (typeof product.currency !== 'string' || !/^[A-Z]{3}$/.test(product.currency)) return '—'
    if (currency !== null && currency !== product.currency) return 'Mixed currencies'
    currency = product.currency
    const value = typeof product.price === 'number' ? String(product.price) : product.price
    const match = typeof value === 'string' ? /^(\d+)(?:\.(\d{1,2}))?$/.exec(value) : null
    if (!match) return '—'
    sumMinor += BigInt(match[1]!) * BigInt(100) + BigInt((match[2] ?? '').padEnd(2, '0'))
  }
  const count = BigInt(products.length)
  const averageMinor = (sumMinor + count / BigInt(2)) / count
  if (averageMinor > BigInt(Number.MAX_SAFE_INTEGER)) return '—'
  return new Intl.NumberFormat('uk-UA', {
    style: 'currency',
    currency: currency!,
  }).format(Number(averageMinor) / 100)
}
