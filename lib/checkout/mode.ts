export type CheckoutMode = 'disabled' | 'test' | 'live'

type CheckoutEnvironment = Readonly<Record<string, string | undefined>>

export function getCheckoutMode(env: CheckoutEnvironment = process.env): CheckoutMode {
  const testRequested = env.COFFEO_TEST_CHECKOUT_UI === '1'
  const liveRequested = env.COFFEO_LIVE_CHECKOUT === '1'

  if (testRequested && liveRequested) return 'disabled'
  if (liveRequested && env.VERCEL_ENV === 'production') return 'live'
  if (testRequested && env.VERCEL_ENV !== 'production') return 'test'
  return 'disabled'
}

export function isCheckoutWrite(method: string, segments: readonly string[]): boolean {
  if (method !== 'POST') return false
  return (
    (segments.length === 1 && segments[0] === 'orders') ||
    (segments.length === 2 && segments[0] === 'checkout' && segments[1] === 'quotes')
  )
}
