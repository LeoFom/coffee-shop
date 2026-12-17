import 'server-only'
import {
  codReceiptsSummaryResponse,
  orderDetailResponse,
  orderListResponse,
} from '@/lib/contracts/v1/schema'
import { nodejsFetchResult } from '@/lib/nodejs/fetcher'
import { adminOrderHref, type AdminOrderQuery } from './admin-query'

export function getAdminOrders(query: AdminOrderQuery) {
  const path = adminOrderHref(query).replace('/admin/orders', '/v1/admin/orders')
  return nodejsFetchResult(path, (body) => orderListResponse.parse(body))
}

export function getAdminOrder(id: string) {
  return nodejsFetchResult(`/v1/admin/orders/${id}`, (body) => orderDetailResponse.parse(body))
}

export function getCodReceiptsSummary() {
  return nodejsFetchResult('/v1/admin/cod-receipts/summary', (body) =>
    codReceiptsSummaryResponse.parse(body),
  )
}
