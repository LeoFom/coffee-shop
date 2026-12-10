import { nodejsFetchResult } from '@/lib/nodejs/fetcher'
import { requireData } from '@/lib/nodejs/result'
import { cartDTO } from '@/lib/contracts/v1/schema'

export async function getCartCount(): Promise<number> {
  const result = await nodejsFetchResult('/v1/cart', (body) => cartDTO.parse(body))
  return requireData(result).items.reduce((sum, item) => sum + item.quantity, 0)
}
