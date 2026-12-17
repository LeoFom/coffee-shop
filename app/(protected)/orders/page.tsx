import Link from 'next/link'
import type { Metadata } from 'next'
import { z } from 'zod'
import { requireUser } from '@/lib/auth/requireUser'
import { getCustomerOrders } from '@/lib/orders/customer-data'
import { formatOrderMoney } from '@/lib/orders/format-money'
import { formatOrderDate, orderStatusLabels, paymentStatusLabels } from '@/lib/orders/status'

export const metadata: Metadata = { title: 'Мої замовлення | Coffeo' }

const pageQuery = z.strictObject({ page: z.coerce.number().int().min(1).max(10000).default(1) })

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await requireUser('/orders')
  const query = pageQuery.safeParse(await searchParams)
  const result = query.success ? await getCustomerOrders(query.data.page) : null
  const page = result?.ok ? result.data.page : null

  return (
    <main className="mx-auto min-h-[65vh] max-w-5xl px-4 pb-20 pt-10 text-brand-brown sm:px-6">
      <header className="mb-8 border-b border-brand-brown/15 pb-6">
        <h1 className="font-serif text-4xl font-semibold">Мої замовлення</h1>
        <p className="mt-2 text-sm text-brand-muted">
          Переглядайте стан, склад і доставку кожного замовлення.
        </p>
      </header>

      {!query.success ? (
        <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm">
          Невірний номер сторінки.{' '}
          <Link href="/orders" className="underline">
            Повернутися до списку
          </Link>
        </div>
      ) : !result?.ok ? (
        <div role="alert" className="rounded-xl border border-brand-brown/20 bg-white p-5 text-sm">
          Не вдалося завантажити замовлення. Оновіть сторінку через кілька секунд.
        </div>
      ) : result.data.data.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-brand-brown/25 bg-white p-8 text-center">
          <p className="text-brand-muted">Замовлень на цій сторінці немає.</p>
          <Link href="/shop" className="mt-4 inline-block font-medium underline underline-offset-4">
            Перейти до каталогу
          </Link>
        </div>
      ) : (
        <ol className="space-y-3">
          {result.data.data.map((order) => (
            <li key={order.id}>
              <Link
                href={`/orders/${order.id}`}
                className="block rounded-2xl border border-brand-brown/15 bg-white p-5 transition-colors hover:bg-[#f7f3ee] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-brown"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <strong className="block break-all font-serif text-xl">
                      {order.orderNumber}
                    </strong>
                    <time dateTime={order.placedAt} className="mt-1 block text-sm text-brand-muted">
                      {formatOrderDate(order.placedAt)}
                    </time>
                  </div>
                  <span className="font-semibold">
                    {formatOrderMoney(order.totalMinor / 100, order.currency)}
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                  <span>{orderStatusLabels[order.status]}</span>
                  <span className="text-brand-muted">
                    {order.paymentStatus
                      ? paymentStatusLabels[order.paymentStatus]
                      : 'Стан оплати невідомий'}
                  </span>
                  <span className="text-brand-muted">{order.itemCount} поз.</span>
                </div>
              </Link>
            </li>
          ))}
        </ol>
      )}

      {page && page.total > page.size && (
        <nav aria-label="Сторінки замовлень" className="mt-6 flex justify-between text-sm">
          {page.number > 1 ? (
            <Link href={`/orders?page=${page.number - 1}`} className="underline underline-offset-4">
              Попередня
            </Link>
          ) : (
            <span />
          )}
          <span>
            Сторінка {page.number} із {Math.max(1, Math.ceil(page.total / page.size))}
          </span>
          {page.number * page.size < page.total ? (
            <Link href={`/orders?page=${page.number + 1}`} className="underline underline-offset-4">
              Наступна
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </main>
  )
}
