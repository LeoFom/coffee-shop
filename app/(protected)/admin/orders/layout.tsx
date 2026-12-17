import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth/requireUser'

export default async function AdminOrdersLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser('/admin/orders')
  if (user.role !== 'Admin') redirect('/dashboard')

  return (
    <div className="w-full bg-[#faf8f5] text-brand-brown">
      <div className="mx-auto flex max-w-6xl items-center gap-5 border-b border-brand-brown/15 px-4 py-4 text-sm sm:px-6">
        <Link href="/admin/orders" className="font-semibold underline-offset-4 hover:underline">
          Замовлення
        </Link>
        <Link
          href="/dashboard/products"
          className="text-brand-muted underline-offset-4 hover:underline"
        >
          Товари
        </Link>
      </div>
      {children}
    </div>
  )
}
