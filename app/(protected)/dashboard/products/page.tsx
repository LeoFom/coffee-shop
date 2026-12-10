import DashboardPage from '@/dashboard/page/DashboardPage'
import { getAdminProductList, toLegacyProduct } from '@/lib/products/list-data'
import { parseListQuery, type SearchParams } from '@/lib/products/list-query'
import { getOrders } from '@/lib/features/api/orders/getOrders'
import { getCartCount } from '@/lib/features/api/cart/getCartCount'
import { requireData } from '@/lib/nodejs/result'
import { requireUser } from '@/lib/auth/requireUser'
import { redirect } from 'next/navigation'

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const user = await requireUser('/dashboard/products')
  if (user.role !== 'Admin') redirect('/dashboard')
  const query = parseListQuery(await searchParams, true)
  if (!query) redirect('/dashboard/products')
  const [productsResult, orders, cartItemCount] = await Promise.all([
    getAdminProductList(query),
    getOrders(),
    getCartCount(),
  ])
  const productsData = requireData(productsResult)
  const totalSpent = orders.reduce((sum, order) => sum + order.totalAmount, 0)

  return (
    <DashboardPage
      productsData={productsData.data.map(toLegacyProduct)}
      adminProducts={productsData.data}
      productList={{ query, page: productsData.page }}
      isAdmin
      initialTab="products"
      orders={orders}
      overview={{
        totalSpent,
        totalOrders: orders.length,
        cartItemCount,
        recentOrders: orders.slice(0, 4),
      }}
    />
  )
}
