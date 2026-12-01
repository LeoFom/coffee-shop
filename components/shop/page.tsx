import Link from 'next/link'
import MyContainer from '@/components/ui/MyContainer'
import FilterSidebar from '@/components/shop/FilterSidebar'
import CatalogProductCard from '@/components/cards/CatalogProductCard'
import type { ProductsType } from '@/types/products.types'
import type { PublicListQuery } from '@/lib/products/list-query'
import { listHref } from '@/lib/products/list-query'

type Page = { number: number; size: number; total: number }

export default function ShopPage({
  productsData,
  query,
  page,
}: {
  productsData: ProductsType[]
  query: PublicListQuery
  page: Page
}) {
  const pages = Math.ceil(page.total / page.size)
  const from = page.total === 0 ? 0 : (page.number - 1) * page.size + 1
  const to = Math.min(page.number * page.size, page.total)

  return (
    <div className="min-h-screen bg-brand-bg pb-24 pt-32">
      <MyContainer>
        <div className="mb-12 border-b border-brand-brown/10 pb-8">
          <h1 className="mb-4 font-serif text-4xl font-bold text-brand-brown md:text-5xl">Shop</h1>
          <p className="max-w-2xl text-brand-muted">
            Explore our freshly roasted beans, brewing equipment, and exclusive merchandise.
          </p>
        </div>

        <div className="flex flex-col gap-12 lg:flex-row">
          <FilterSidebar query={query} />
          <div className="min-w-0 flex-1">
            <p className="mb-6 text-sm text-brand-muted" aria-live="polite">
              Showing {from}–{to} of {page.total} products
            </p>
            {productsData.length > 0 ? (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {productsData.map((product) => (
                  <CatalogProductCard key={product.id} product={product} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border-2 border-dashed border-brand-brown/20 py-20 text-center">
                <h2 className="mb-2 font-serif text-xl text-brand-brown">No products found</h2>
                <p className="text-brand-muted">Try another filter or page.</p>
                <Link
                  href="/shop"
                  className="mt-4 inline-block font-medium text-brand-brown underline"
                >
                  Clear filters
                </Link>
              </div>
            )}
            {pages > 1 && (
              <nav
                aria-label="Catalog pages"
                className="mt-10 flex items-center justify-center gap-5"
              >
                {page.number > 1 ? (
                  <Link
                    href={listHref('/shop', query, page.number - 1)}
                    className="text-brand-brown underline"
                  >
                    Previous
                  </Link>
                ) : (
                  <span className="text-brand-muted">Previous</span>
                )}
                <span className="text-sm text-brand-muted">
                  Page {page.number} of {pages}
                </span>
                {page.number < pages ? (
                  <Link
                    href={listHref('/shop', query, page.number + 1)}
                    className="text-brand-brown underline"
                  >
                    Next
                  </Link>
                ) : (
                  <span className="text-brand-muted">Next</span>
                )}
              </nav>
            )}
          </div>
        </div>
      </MyContainer>
    </div>
  )
}
