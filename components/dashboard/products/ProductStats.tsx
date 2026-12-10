'use client'

import DashboardCard from '../ui/DashboardCard'
import { averageCatalogPrice } from '@/lib/products/average-price'
import type { ProductDTO } from '@/lib/contracts/v1/schema'

export default function ProductStats({
  totalProducts,
  products,
}: {
  totalProducts: number
  products: ProductDTO[]
}) {
  const withDiscount = products.filter(
    (product) => Number(product.memberDiscountPercent) > 0,
  ).length

  const stats = [
    { label: 'Total matching products', value: String(totalProducts) },
    { label: 'Discounted on this page', value: String(withDiscount) },
    {
      label: 'Average on this page',
      value: averageCatalogPrice(
        products.map((product) => ({
          price: (product.priceMinor / 100).toFixed(2),
          currency: product.currency,
        })),
      ),
    },
  ]

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {stats.map((stat) => (
        <DashboardCard key={stat.label} className="p-6">
          <p className="text-sm text-brand-muted mb-2">{stat.label}</p>
          <h3 className="text-3xl font-serif font-bold text-brand-brown">{stat.value}</h3>
        </DashboardCard>
      ))}
    </div>
  )
}
