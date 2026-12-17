export function formatOrderMoney(amount: number, currency: string) {
  if (!Number.isFinite(amount)) return '—'
  try {
    return new Intl.NumberFormat('uk-UA', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${amount.toFixed(2)} ${currency || '—'}`
  }
}

export function formatUahMinorString(amountMinor: string) {
  const amount = BigInt(amountMinor)
  const hryvnias = new Intl.NumberFormat('uk-UA').format(amount / BigInt(100))
  const kopiykas = (amount % BigInt(100)).toString().padStart(2, '0')
  return `${hryvnias},${kopiykas} ₴`
}
