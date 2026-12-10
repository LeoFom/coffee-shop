import { ProductsType } from '@/types/products.types'
import { CartItem } from '@/types/checkout.types'
import { addCartItem } from '@/lib/features/api/cart/mutateCart'

type ProductPriceFields = ProductsType & {
  memberDiscountPercent?: number
}

/** Display the current product price; checkout discounts need a server quote. */
export function cartPriceAtAdding(product: ProductPriceFields): number {
  const price = Number(product.price)
  return Number.isFinite(price) ? price : 0
}

export function mapCartItem(row: {
  id?: string
  quantity?: number
  priceAtAdding?: unknown
  product?: ProductsType | null
}): CartItem | null {
  if (!row?.id || !row.product) {
    return null
  }

  return {
    id: row.id,
    product: row.product,
    quantity: Number(row.quantity) || 1,
    priceAtAdding: Number(row.priceAtAdding),
  }
}

export async function addProductToCart(
  product: ProductsType,
  quantity = 1,
): Promise<'ok' | 'unauthenticated' | 'conflict' | 'error'> {
  return addCartItem(product.id, quantity)
}
