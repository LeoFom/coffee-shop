import type { ProductDTO } from '@/lib/contracts/v1/schema'
import type { ProductsType } from '@/types/products.types'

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
