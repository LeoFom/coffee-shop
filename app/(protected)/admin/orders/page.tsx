import Link from 'next/link'
import type { Metadata } from 'next'
import DashboardInput from '@/components/dashboard/ui/DashboardInput'
import DashboardSelect from '@/components/dashboard/ui/DashboardSelect'
import { adminOrderListQuery } from '@/lib/contracts/v1/schema'
import { getAdminOrders, getCodReceiptsSummary } from '@/lib/orders/admin-data'
import {
  adminOrderHref,
  parseAdminOrderQuery,
  type OrderSearchParams,
} from '@/lib/orders/admin-query'
import { formatOrderDate, orderStatusLabels, paymentStatusLabels } from '@/lib/orders/status'
import { formatOrderMoney, formatUahMinorString } from '@/lib/orders/format-money'

export const metadata: Metadata = { title: 'Керування замовленнями | Coffeo' }

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<OrderSearchParams>
}) {
  const query = parseAdminOrderQuery(await searchParams)
  const [result, receipts] = await Promise.all([
    query ? getAdminOrders(query) : Promise.resolve(null),
    getCodReceiptsSummary(),
  ])
  const page = result?.ok ? result.data.page : null

  return (
    <main className="mx-auto min-h-[70vh] max-w-6xl px-4 pb-20 pt-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl font-semibold tracking-tight">Замовлення</h1>
          <p className="mt-2 max-w-2xl text-sm text-brand-muted">
            Нові заявки, відправлення та історія обробки магазину.
          </p>
        </div>
        {page && <p className="text-sm text-brand-muted">Знайдено: {page.total}</p>}
      </div>

      <section
        className="mb-7 rounded-2xl border border-brand-brown/15 bg-white p-5"
        aria-label="Підтверджені COD-надходження"
      >
        <p className="text-sm text-brand-muted">Підтверджено отримано, COD</p>
        {receipts.ok ? (
          <>
            <p className="mt-1 font-serif text-3xl font-semibold">
              {formatUahMinorString(receipts.data.data.totalMinor)}
            </p>
            <p className="mt-1 text-xs text-brand-muted">
              {receipts.data.data.count} підтверджених оплат · усі замовлення · до повернень
            </p>
          </>
        ) : (
          <p role="status" className="mt-2 text-sm text-brand-muted">
            Підсумок оплат зараз недоступний. Оновіть сторінку пізніше.
          </p>
        )}
      </section>

      <form
        action="/admin/orders"
        method="get"
        className="mb-7 grid gap-3 rounded-2xl border border-brand-brown/15 bg-white p-4 md:grid-cols-6"
      >
        <label className="md:col-span-2">
          <span className="mb-1 block text-sm font-medium">Номер</span>
          <DashboardInput
            name="number"
            type="search"
            maxLength={100}
            defaultValue={query?.number ?? ''}
            placeholder="Пошук за номером"
          />
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium">Стан</span>
          <DashboardSelect name="status" defaultValue={query?.status ?? ''}>
            <option value="">Усі</option>
            {adminOrderListQuery.shape.status.unwrap().options.map((status) => (
              <option key={status} value={status}>
                {orderStatusLabels[status]}
              </option>
            ))}
          </DashboardSelect>
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium">Від дати</span>
          <DashboardInput name="dateFrom" type="date" defaultValue={query?.dateFrom ?? ''} />
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium">До дати</span>
          <DashboardInput name="dateTo" type="date" defaultValue={query?.dateTo ?? ''} />
        </label>
        <div className="flex items-end gap-2">
          <button
            type="submit"
            className="h-11 flex-1 rounded-xl bg-brand-brown px-4 text-sm font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-brown"
          >
            Застосувати
          </button>
          <Link
            href="/admin/orders"
            className="rounded-xl px-2 py-3 text-sm underline underline-offset-4"
          >
            Скинути
          </Link>
        </div>
      </form>

      {!query ? (
        <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm">
          Перевірте фільтри та діапазон дат.{' '}
          <Link href="/admin/orders" className="underline">
            Скинути фільтри
          </Link>
        </div>
      ) : !result?.ok ? (
        <div role="alert" className="rounded-xl border border-brand-brown/20 bg-white p-5 text-sm">
          Не вдалося завантажити замовлення. Оновіть сторінку через кілька секунд.
        </div>
      ) : result.data.data.length === 0 ? (
        <div className="rounded-xl border border-dashed border-brand-brown/25 bg-white p-8 text-center text-brand-muted">
          За цими фільтрами замовлень немає.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-brand-brown/15 bg-white">
          <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] gap-4 border-b border-brand-brown/10 px-5 py-3 text-xs font-semibold text-brand-muted md:grid">
            <span>Замовлення</span>
            <span>Стан</span>
            <span>Сума</span>
            <span>Дата</span>
          </div>
          {result.data.data.map((order) => (
            <Link
              key={order.id}
              href={`/admin/orders/${order.id}`}
              className="grid gap-2 border-b border-brand-brown/10 px-5 py-4 transition-colors last:border-b-0 hover:bg-[#f7f3ee] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-brown md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] md:items-center md:gap-4"
            >
              <span className="min-w-0">
                <strong className="block truncate text-sm">{order.orderNumber}</strong>
                <span className="text-xs text-brand-muted">{order.itemCount} поз.</span>
              </span>
              <span className="text-sm">{orderStatusLabels[order.status]}</span>
              <span className="text-sm font-semibold">
                {formatOrderMoney(order.totalMinor / 100, order.currency)}
              </span>
              <time dateTime={order.placedAt} className="text-sm text-brand-muted">
                {formatOrderDate(order.placedAt)}
              </time>
            </Link>
          ))}
        </div>
      )}

      {query && page && page.total > page.size && (
        <nav
          aria-label="Сторінки замовлень"
          className="mt-6 flex items-center justify-between gap-3 text-sm"
        >
          {page.number > 1 ? (
            <Link
              href={adminOrderHref(query, page.number - 1)}
              className="underline underline-offset-4"
            >
              Попередня
            </Link>
          ) : (
            <span />
          )}
          <span>
            Сторінка {page.number} із {Math.max(1, Math.ceil(page.total / page.size))}
          </span>
          {page.number * page.size < page.total ? (
            <Link
              href={adminOrderHref(query, page.number + 1)}
              className="underline underline-offset-4"
            >
              Наступна
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
      {result?.ok && result.data.data.some((order) => order.status === 'Pending') && (
        <p className="mt-8 text-xs text-brand-muted">
          Замовлення в очікуванні потребують ручної перевірки. Автоматичного скасування за часом
          немає.
        </p>
      )}
      {result?.ok && result.data.data.some((order) => order.paymentStatus === 'Pending') && (
        <p className="mt-2 text-xs text-brand-muted">
          Позначка «{paymentStatusLabels.Pending}» не означає отриману оплату.
        </p>
      )}
    </main>
  )
}
