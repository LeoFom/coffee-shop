import Link from 'next/link'
import { PRODUCT_CATEGORIES, ROAST_TYPES } from '@/lib/data/products.data'
import type { PublicListQuery } from '@/lib/products/list-query'

const control = 'w-full rounded-xl border border-brand-brown/20 bg-white px-3 py-2 text-brand-text'

export default function FilterSidebar({ query }: { query: PublicListQuery }) {
  return (
    <aside className="w-full flex-shrink-0 lg:w-64">
      <form action="/shop" method="get" className="space-y-6">
        <div>
          <label htmlFor="shop-search" className="mb-2 block font-serif font-bold text-brand-brown">
            Search products
          </label>
          <input
            id="shop-search"
            name="q"
            type="search"
            maxLength={100}
            defaultValue={query.q ?? ''}
            className={control}
          />
        </div>
        <div>
          <label
            htmlFor="shop-category"
            className="mb-2 block font-serif font-bold text-brand-brown"
          >
            Category
          </label>
          <select
            id="shop-category"
            name="category"
            defaultValue={query.category ?? ''}
            className={control}
          >
            <option value="">All categories</option>
            {PRODUCT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="shop-roast" className="mb-2 block font-serif font-bold text-brand-brown">
            Roast level
          </label>
          <select id="shop-roast" name="roast" defaultValue={query.roast ?? ''} className={control}>
            <option value="">All roast levels</option>
            {ROAST_TYPES.map((roast) => (
              <option key={roast} value={roast}>
                {roast}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="shop-sort" className="mb-2 block font-serif font-bold text-brand-brown">
            Sort by
          </label>
          <select id="shop-sort" name="sort" defaultValue={query.sort} className={control}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Name</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
          </select>
        </div>
        <button
          type="submit"
          className="w-full rounded-xl bg-brand-brown px-4 py-3 font-medium text-white"
        >
          Apply filters
        </button>
        <Link href="/shop" className="block text-center text-sm text-brand-brown underline">
          Clear filters
        </Link>
      </form>
    </aside>
  )
}
