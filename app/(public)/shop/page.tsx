import ShopPage from '@/shop/page'
import Link from 'next/link'
import { CatalogUnavailable } from '@/components/shop/CatalogUnavailable'
import { getPublicProductList, toLegacyProduct } from '@/lib/products/list-data'
import { parseListQuery, type SearchParams } from '@/lib/products/list-query'

export default async function Shop({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = parseListQuery(await searchParams)
  if (!query)
    return (
      <main className="mx-auto max-w-3xl px-6 pb-24 pt-40">
        <h1 className="font-serif text-3xl text-brand-brown">Invalid catalog filters</h1>
        <Link href="/shop" className="mt-4 inline-block text-brand-brown underline">
          Reset filters
        </Link>
      </main>
    )
  const result = await getPublicProductList(query)
  if (!result.ok) return <CatalogUnavailable status={result.status} />
  return (
    <ShopPage
      productsData={result.data.data.map(toLegacyProduct)}
      query={query}
      page={result.data.page}
    />
  )
}
