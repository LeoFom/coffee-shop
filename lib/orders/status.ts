import type { orderStatus } from '@/lib/contracts/v1/schema'
import type { z } from 'zod'

type OrderStatus = z.infer<typeof orderStatus>

export const orderStatusLabels: Record<OrderStatus, string> = {
  Pending: 'Очікує',
  Paid: 'Оплачено (старе)',
  Processing: 'Обробляється',
  Shipped: 'Відправлено',
  Delivered: 'Доставлено',
  Cancelled: 'Скасовано',
  Refunded: 'Повернено (старе)',
}

export const paymentStatusLabels = {
  Pending: 'Очікує оплати',
  Paid: 'Оплачено',
  Failed: 'Оплату не отримано',
  Refunded: 'Кошти повернено',
} as const

export function formatOrderDate(value: string) {
  return new Intl.DateTimeFormat('uk-UA', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Kyiv',
  }).format(new Date(value))
}
