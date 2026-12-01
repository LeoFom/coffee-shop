'use client'

import { useState } from 'react'
import ProductStats from '@/components/dashboard/products/ProductStats'
import ProductToolbar from '@/components/dashboard/products/ProductToolbar'
import ProductTable from '@/components/dashboard/products/ProductTable'
import ProductFormPanel from '@/components/dashboard/products/ProductFormPanel'
import { ProductsType } from '@/types/products.types'
import Link from 'next/link'
import { listHref, type AdminListQuery } from '@/lib/products/list-query'

export type ModealModeType = 'create' | 'editing' | null

export default function ProductTab({
  list,
}: {
  list: { query: AdminListQuery; page: { number: number; size: number; total: number } }
}) {
  const [modalMode, setModalMode] = useState<ModealModeType>(null)

  const [editingProduct, setEditingProduct] = useState<ProductsType | undefined>(undefined)

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8">
        <h1 className="text-4xl font-serif font-bold text-brand-brown mb-2">Products</h1>

        <p className="text-brand-muted max-w-2xl">
          Manage your catalog, pricing, discounts and product availability.
        </p>
        <p className="mt-3 text-sm text-brand-muted">
          Create, edit and archive actions are being updated. The product list and filters are
          available.
        </p>
      </div>

      <div className="space-y-6">
        <ProductStats totalProducts={list.page.total} />

        <ProductToolbar
          key={JSON.stringify(list.query)}
          query={list.query}
          onCreate={() => {
            setModalMode('create')
          }}
        />

        <ProductTable
          onEdit={() => {
            setModalMode('editing')
          }}
          setEditingProductAction={setEditingProduct}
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
        open={!!modalMode}
        modalMode={modalMode}
        editingProduct={editingProduct}
        setEditingProductAction={setEditingProduct}
        onClose={() => {
          setEditingProduct(undefined)
          setModalMode(null)
        }}
      />
    </div>
  )
}
