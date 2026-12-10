import { requireUser } from '@/lib/auth/requireUser'
import CheckoutClient from '@/components/checkout/CheckoutClient'

export default async function CheckoutPage() {
  const user = await requireUser('/checkout')
  return (
    <CheckoutClient
      userId={user.id}
      testAdapterEnabled={process.env.COFFEO_TEST_CHECKOUT_UI === '1'}
    />
  )
}
