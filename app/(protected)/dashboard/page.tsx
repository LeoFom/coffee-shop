import DashboardPage from '@/dashboard/page/DashboardPage'
import { getProducts } from '@/lib/features/api/products/getProducts'
import { requireUser } from '@/lib/auth/requireUser'
import { getOrders } from '@/lib/features/api/orders/getOrders'
import { getCartCount } from '@/lib/features/api/cart/getCartCount'
import { requireData } from '@/lib/nodejs/result'
import { redirect } from 'next/navigation'

async function Dashboard({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams
  const user = await requireUser('/dashboard')
  const isAdmin = user.role === 'Admin'
  if (isAdmin) redirect('/admin/orders')
  const [productsResult, orders, cartItemCount] = await Promise.all([
    isAdmin ? getProducts() : Promise.resolve(null),
    getOrders(),
    getCartCount(),
  ])
  const productsData = productsResult ? requireData(productsResult) : []

  return (
    <DashboardPage
      productsData={productsData ?? []}
      isAdmin={isAdmin}
      initialTab={tab === 'orders' ? 'orders' : 'overview'}
      orders={orders}
      overview={{
        totalOrders: orders.length,
        cartItemCount,
        recentOrders: orders.slice(0, 4),
      }}
    />
  )
}

export default Dashboard
