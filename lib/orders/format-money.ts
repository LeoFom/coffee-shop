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
