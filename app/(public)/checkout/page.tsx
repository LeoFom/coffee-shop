import { requireUser } from '@/lib/auth/requireUser'
import CheckoutClient from '@/components/checkout/CheckoutClient'
import { getCheckoutMode } from '@/lib/checkout/mode'
import { notFound } from 'next/navigation'

export default async function CheckoutPage() {
  if (getCheckoutMode() === 'disabled') notFound()
  const user = await requireUser('/checkout')
  return <CheckoutClient userId={user.id} />
}
