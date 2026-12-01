import { nodejsFetchResult } from '@/lib/nodejs/fetcher'
import { requireData } from '@/lib/nodejs/result'
import type { ProductsType } from '@/types/products.types'
import { productResponse } from '@/lib/contracts/v1/schema'
import { toLegacyProduct } from '@/lib/products/list-data'

export async function getProductsBySlug(slug: string): Promise<ProductsType | null> {
  const result = await nodejsFetchResult('/v1/products/slug/' + encodeURIComponent(slug), (body) =>
    toLegacyProduct(productResponse.parse(body).data),
  )
  if (!result.ok && result.status === 404) return null
  return requireData(result)
}
