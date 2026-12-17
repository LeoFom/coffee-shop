import 'server-only'
import { orderDetailResponse, orderListResponse } from '@/lib/contracts/v1/schema'
import { nodejsFetchResult } from '@/lib/nodejs/fetcher'

export function getCustomerOrders(page: number) {
  return nodejsFetchResult(`/v1/orders?page=${page}&pageSize=10`, (body) =>
    orderListResponse.parse(body),
  )
}

export function getCustomerOrder(id: string) {
  return nodejsFetchResult(`/v1/orders/${id}`, (body) => orderDetailResponse.parse(body))
}
