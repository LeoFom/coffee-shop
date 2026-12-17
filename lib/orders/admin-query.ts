import { adminOrderListQuery } from '@/lib/contracts/v1/schema'
import type { z } from 'zod'

export type AdminOrderQuery = z.infer<typeof adminOrderListQuery>
export type OrderSearchParams = Record<string, string | string[] | undefined>

export function parseAdminOrderQuery(params: OrderSearchParams): AdminOrderQuery | null {
  const entries = Object.entries(params).filter(([, value]) => value !== undefined && value !== '')
  const parsed = adminOrderListQuery.safeParse(Object.fromEntries(entries))
  return parsed.success ? parsed.data : null
}

export function adminOrderHref(query: AdminOrderQuery, page = query.page) {
  const params = new URLSearchParams()
  if (query.number) params.set('number', query.number)
  if (query.status) params.set('status', query.status)
  if (query.dateFrom) params.set('dateFrom', query.dateFrom)
  if (query.dateTo) params.set('dateTo', query.dateTo)
  if (page !== 1) params.set('page', String(page))
  if (query.pageSize !== 20) params.set('pageSize', String(query.pageSize))
  const search = params.toString()
  return search ? `/admin/orders?${search}` : '/admin/orders'
}
