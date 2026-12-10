'use client'

import DashboardCard from '@/components/dashboard/ui/DashboardCard'
import DashboardBadge from '@/components/dashboard/ui/DashboardBadge'
import DashboardButton from '@/components/dashboard/ui/DashboardButton'
import ProductPhoto from '@/components/shop/ProductPhoto'
import type { ProductDTO } from '@/lib/contracts/v1/schema'

type Props = {
  products: ProductDTO[]
  busyId: string | null
  onEdit: (product: ProductDTO) => void
  onAdjust: (product: ProductDTO) => void
  onArchive: (product: ProductDTO) => void
}

export default function ProductTable({ products, busyId, onEdit, onAdjust, onArchive }: Props) {
  return (
    <DashboardCard className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[940px]">
          <thead className="border-b border-brand-brown/10 bg-card-sand text-left text-sm text-brand-muted">
            <tr>
              <th scope="col" className="p-4">
                Product
              </th>
              <th scope="col" className="p-4">
                Category
              </th>
              <th scope="col" className="p-4">
                Price
              </th>
              <th scope="col" className="p-4">
                Stock
              </th>
              <th scope="col" className="p-4">
                Status
              </th>
              <th scope="col" className="p-4">
                Created
              </th>
              <th scope="col" className="p-4 text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {products.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-brand-muted">
                  No products match these filters.
                </td>
              </tr>
            )}
            {products.map((product) => (
              <tr key={product.id} className="border-b border-brand-brown/5 align-top text-sm">
                <td className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-card-sand text-xs text-brand-muted">
                      <ProductPhoto
                        key={product.imageUrl ?? 'none'}
                        src={product.imageUrl}
                        alt={product.name}
                        sizes="48px"
                      />
                    </div>
                    <div>
                      <p className="font-medium text-brand-brown">{product.name}</p>
                      <p className="text-brand-muted">{product.sku ?? 'No SKU'}</p>
                    </div>
                  </div>
                </td>
                <td className="p-4">
                  {product.category}
                  {product.coffeeDetails?.roast ? ` · ${product.coffeeDetails.roast}` : ''}
                </td>
                <td className="p-4 font-medium text-brand-brown">
                  {new Intl.NumberFormat('uk-UA', {
                    style: 'currency',
                    currency: product.currency,
                  }).format(product.priceMinor / 100)}
                  {Number(product.memberDiscountPercent) > 0 && (
                    <span className="block text-xs text-brand-muted">
                      Member discount {product.memberDiscountPercent}%
                    </span>
                  )}
                </td>
                <td className="p-4">{product.stockQuantity}</td>
                <td className="p-4">
                  <DashboardBadge variant={product.isActive ? 'success' : 'inactive'}>
                    {product.isActive ? 'Active' : 'Archived'}
                  </DashboardBadge>
                </td>
                <td className="p-4 text-brand-muted">{product.createdAt.slice(0, 10)}</td>
                <td className="p-4 text-right">
                  <div className="flex justify-end gap-1">
                    <DashboardButton type="button" variant="ghost" onClick={() => onEdit(product)}>
                      Edit
                    </DashboardButton>
                    <DashboardButton
                      type="button"
                      variant="ghost"
                      onClick={() => onAdjust(product)}
                    >
                      Adjust stock
                    </DashboardButton>
                    {product.isActive && (
                      <DashboardButton
                        type="button"
                        variant="danger"
                        disabled={busyId === product.id}
                        onClick={() => onArchive(product)}
                      >
                        Archive
                      </DashboardButton>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DashboardCard>
  )
}
