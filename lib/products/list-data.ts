import { productsResponse } from '@/lib/contracts/v1/schema'
import { nodejsFetchResult } from '@/lib/nodejs/fetcher'
import type { AdminListQuery, PublicListQuery } from './list-query'
export { toLegacyProduct } from './to-legacy-product'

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
