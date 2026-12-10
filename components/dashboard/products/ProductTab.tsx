'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import ProductStats from '@/components/dashboard/products/ProductStats'
import ProductToolbar from '@/components/dashboard/products/ProductToolbar'
import ProductTable from '@/components/dashboard/products/ProductTable'
import ProductFormPanel from '@/components/dashboard/products/ProductFormPanel'
import StockAdjustmentPanel from '@/components/dashboard/products/StockAdjustmentPanel'
import type { ProductDTO } from '@/lib/contracts/v1/schema'
import { patchAdminProduct } from '@/lib/products/admin-actions'
import Link from 'next/link'
import { listHref, type AdminListQuery } from '@/lib/products/list-query'

export default function ProductTab({
  list,
  products,
}: {
  list: { query: AdminListQuery; page: { number: number; size: number; total: number } }
  products: ProductDTO[]
}) {
  const router = useRouter()
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<ProductDTO | undefined>()
  const [adjustingProduct, setAdjustingProduct] = useState<ProductDTO | undefined>()
  const [busyId, setBusyId] = useState<string | null>(null)

  async function archive(product: ProductDTO) {
    if (
      !window.confirm(
        `Archive “${product.name}”? It will disappear from the public catalog; order history is retained.`,
      )
    )
      return
    setBusyId(product.id)
    try {
      await patchAdminProduct(product.id, { expectedRevision: product.revision, isActive: false })
      toast.success('Product archived')
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not archive product')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8">
        <h1 className="text-4xl font-serif font-bold text-brand-brown mb-2">Products</h1>

        <p className="text-brand-muted max-w-2xl">
          Manage catalog details, stock and availability.
        </p>
      </div>

      <div className="space-y-6">
        <ProductStats totalProducts={list.page.total} products={products} />

        <ProductToolbar
          key={JSON.stringify(list.query)}
          query={list.query}
          onCreate={() => {
            setEditingProduct(undefined)
            setEditorOpen(true)
          }}
        />

        <ProductTable
          products={products}
          busyId={busyId}
          onEdit={(product) => {
            setEditingProduct(product)
            setEditorOpen(true)
          }}
          onAdjust={setAdjustingProduct}
          onArchive={archive}
        />
        <nav
          aria-label="Admin product pages"
          className="flex items-center justify-center gap-5 text-sm text-brand-brown"
        >
          {list.page.number > 1 ? (
            <Link
              href={listHref('/dashboard/products', list.query, list.page.number - 1)}
              className="underline"
            >
              Previous
            </Link>
          ) : (
            <span className="text-brand-muted">Previous</span>
          )}
          <span>
            Page {list.page.number} of {Math.max(1, Math.ceil(list.page.total / list.page.size))} ·{' '}
            {list.page.total} products
          </span>
          {list.page.number * list.page.size < list.page.total ? (
            <Link
              href={listHref('/dashboard/products', list.query, list.page.number + 1)}
              className="underline"
            >
              Next
            </Link>
          ) : (
            <span className="text-brand-muted">Next</span>
          )}
        </nav>
      </div>

      <ProductFormPanel
        open={editorOpen}
        editingProduct={editingProduct}
        onClose={() => {
          setEditorOpen(false)
          setEditingProduct(undefined)
        }}
      />
      <StockAdjustmentPanel
        product={adjustingProduct}
        onClose={() => setAdjustingProduct(undefined)}
      />
    </div>
  )
}
