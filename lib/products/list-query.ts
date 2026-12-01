import { adminProductQuery, productQuery } from '../contracts/v1/schema'
import type { z } from 'zod'

export type PublicListQuery = z.infer<typeof productQuery>
export type AdminListQuery = z.infer<typeof adminProductQuery>
export type SearchParams = Record<string, string | string[] | undefined>

export function parseListQuery(raw: SearchParams, admin: true): AdminListQuery | null
export function parseListQuery(raw: SearchParams, admin?: false): PublicListQuery | null
export function parseListQuery(raw: SearchParams, admin = false) {
  if (Object.values(raw).some((value) => Array.isArray(value))) return null
  const entries = Object.entries(raw).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '',
  )
  const schema = admin ? adminProductQuery : productQuery
  const result = schema.safeParse(Object.fromEntries(entries))
  return result.success ? result.data : null
}

export function listHref(
  path: string,
  query: PublicListQuery | AdminListQuery,
  page: number,
): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (key !== 'page' && value !== undefined) params.set(key, String(value))
  }
  params.set('page', String(page))
  return `${path}?${params}`
}
