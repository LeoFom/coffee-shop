'use client'

import DashboardInput from '@/components/dashboard/ui/DashboardInput'
import DashboardSelect from '@/components/dashboard/ui/DashboardSelect'
import DashboardButton from '@/components/dashboard/ui/DashboardButton'
import type { AdminListQuery } from '@/lib/products/list-query'

export default function ProductToolbar({
  onCreate,
  query,
}: {
  onCreate: () => void
  query: AdminListQuery
}) {
  return (
    <div className="sticky top-4 z-20 rounded-2xl border border-brand-brown/10 bg-white p-4 shadow-sm">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <form
          action="/dashboard/products"
          method="get"
          className="flex flex-1 flex-col gap-3 lg:flex-row"
        >
          <label className="sr-only" htmlFor="admin-product-search">
            Search products
          </label>
          <DashboardInput
            id="admin-product-search"
            name="q"
            type="search"
            maxLength={100}
            defaultValue={query.q ?? ''}
            placeholder="Search products..."
            className="lg:max-w-sm"
          />
          <label className="sr-only" htmlFor="admin-product-category">
            Category
          </label>
          <DashboardSelect
            id="admin-product-category"
            name="category"
            defaultValue={query.category ?? ''}
            className="lg:w-48"
          >
            <option value="">All categories</option>
            <option value="Coffee">Coffee</option>
            <option value="Equipment">Equipment</option>
            <option value="Merchandise">Merchandise</option>
          </DashboardSelect>
          <label className="sr-only" htmlFor="admin-product-status">
            Status
          </label>
          <DashboardSelect
            id="admin-product-status"
            name="status"
            defaultValue={query.status}
            className="lg:w-40"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </DashboardSelect>
          <label className="sr-only" htmlFor="admin-product-sort">
            Sort
          </label>
          <DashboardSelect
            id="admin-product-sort"
            name="sort"
            defaultValue={query.sort}
            className="lg:w-48"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Name</option>
            <option value="price_asc">Price low to high</option>
            <option value="price_desc">Price high to low</option>
          </DashboardSelect>
          <label className="sr-only" htmlFor="admin-product-page-size">
            Products per page
          </label>
          <DashboardSelect
            id="admin-product-page-size"
            name="pageSize"
            defaultValue={query.pageSize}
            className="lg:w-28"
          >
            <option value="10">10</option>
            <option value="20">20</option>
            <option value="50">50</option>
          </DashboardSelect>
          <button type="submit" className="rounded-xl bg-brand-brown px-4 py-2 text-white">
            Apply
          </button>
        </form>
        <DashboardButton onClick={onCreate} disabled title="Product editing is being updated">
          + Add Product
        </DashboardButton>
      </div>
    </div>
  )
}
