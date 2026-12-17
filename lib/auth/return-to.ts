const allowed = ['/dashboard', '/dashboard/products', '/orders', '/profile', '/membership'] as const

export function safeReturnTo(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\'))
    return '/dashboard'
  try {
    const url = new URL(value, 'https://coffeo.invalid')
    if (url.origin !== 'https://coffeo.invalid' || url.username || url.password || url.hash)
      return '/dashboard'
    const customerOrderDetail =
      /^\/orders\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(url.pathname)
    if (!allowed.includes(url.pathname as (typeof allowed)[number]) && !customerOrderDetail)
      return '/dashboard'
    return url.pathname
  } catch {
    return '/dashboard'
  }
}
