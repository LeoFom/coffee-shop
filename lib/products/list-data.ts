import { productsResponse, type ProductDTO } from '@/lib/contracts/v1/schema'
import { nodejsFetchResult } from '@/lib/nodejs/fetcher'
import type { ProductsType } from '@/types/products.types'
import type { AdminListQuery, PublicListQuery } from './list-query'

function path(admin: boolean, query: PublicListQuery | AdminListQuery) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value))
  }
  return `${admin ? '/v1/admin/products' : '/v1/products'}?${params}`
}

export function getPublicProductList(query: PublicListQuery) {
  return nodejsFetchResult(path(false, query), (body) => productsResponse.parse(body))
}

export function getAdminProductList(query: AdminListQuery) {
  return nodejsFetchResult(path(true, query), (body) => productsResponse.parse(body))
}

export function toLegacyProduct(product: ProductDTO): ProductsType {
  const details = product.coffeeDetails
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description ?? '',
    imageUrl: product.imageUrl ?? '',
    category: product.category,
    price: product.priceMinor / 100,
    discount: Number(product.memberDiscountPercent),
    currency: product.currency,
    isActive: product.isActive,
    stockQuantity: product.stockQuantity,
    createdAt: product.createdAt,
    coffeeDetails: details
      ? {
          coffeeType: details.coffeeType,
          roast: details.roast ?? undefined,
          originCountry: details.originCountry ?? undefined,
          region: details.region ?? undefined,
          farm: details.farm ?? undefined,
          processingStation: details.processingStation ?? undefined,
          variety: details.variety ?? undefined,
          processingMethod: details.processingMethod ?? undefined,
          altitudeMin: details.altitudeMin ?? undefined,
          altitudeMax: details.altitudeMax ?? undefined,
          scaScore: details.scaScore ? Number(details.scaScore) : undefined,
          arabicaPercent: details.arabicaPercent ?? undefined,
          robustaPercent: details.robustaPercent ?? undefined,
          acidity: details.acidity ?? undefined,
          sweetness: details.sweetness ?? undefined,
          bitterness: details.bitterness ?? undefined,
          body: details.body ?? undefined,
          caffeineLevel: details.caffeineLevel ?? undefined,
          weightGrams: details.weightGrams ?? undefined,
        }
      : undefined,
  }
}
