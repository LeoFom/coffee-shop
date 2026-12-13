import { fetchWithAuth } from '@/lib/auth/fetchWithAuth'
import type { CartItem } from '@/types/checkout.types'
import { cartDTO, type CartDTO } from '@/lib/contracts/v1/schema'
import { toLegacyProduct } from '@/lib/products/to-legacy-product'

export class CartSnapshotError extends Error {
  constructor(readonly status: number) {
    super(`Cart unavailable: ${status}`)
    this.name = 'CartSnapshotError'
  }
}

export function toCartSnapshot(data: CartDTO): { items: CartItem[]; revision: number } {
  return {
    revision: data.revision,
    items: data.items.flatMap((item) =>
      item.product
        ? [
            {
              id: item.id,
              product: toLegacyProduct(item.product),
              quantity: item.quantity,
              priceAtAdding: item.unitPriceMinor / 100,
            },
          ]
        : [],
    ),
  }
}

export async function getCartSnapshot(): Promise<{ items: CartItem[]; revision: number }> {
  const response = await fetchWithAuth('/api/v1/cart')
  if (!response.ok) throw new CartSnapshotError(response.status)
  const data: unknown = await response.json()
  return toCartSnapshot(cartDTO.parse(data))
}

export async function getCartItems(): Promise<CartItem[]> {
  return (await getCartSnapshot()).items
}
