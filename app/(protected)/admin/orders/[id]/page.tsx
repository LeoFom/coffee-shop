import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import OrderActions from '@/components/dashboard/orders/OrderActions'
import { orderIdParam } from '@/lib/contracts/v1/schema'
import { getAdminOrder } from '@/lib/orders/admin-data'
import { formatOrderMoney } from '@/lib/orders/format-money'
import { formatOrderDate, orderStatusLabels, paymentStatusLabels } from '@/lib/orders/status'

export const metadata: Metadata = { title: 'Деталі замовлення | Coffeo' }

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const parsed = orderIdParam.safeParse(await params)
  if (!parsed.success) notFound()
  const result = await getAdminOrder(parsed.data.id)
  if (!result.ok && result.status === 404) notFound()
  if (!result.ok)
    return (
      <main className="mx-auto min-h-[70vh] max-w-6xl px-4 py-12 sm:px-6" role="alert">
        <h1 className="font-serif text-3xl">Не вдалося завантажити замовлення</h1>
        <p className="mt-3 text-brand-muted">Оновіть сторінку через кілька секунд.</p>
        <Link href="/admin/orders" className="mt-5 inline-block underline">
          До списку замовлень
        </Link>
      </main>
    )

  const order = result.data.data
  return (
    <main className="mx-auto min-h-[70vh] max-w-6xl px-4 pb-20 pt-10 sm:px-6">
      <Link href="/admin/orders" className="text-sm text-brand-muted underline underline-offset-4">
        Усі замовлення
      </Link>
      <header className="mt-5 flex flex-wrap items-end justify-between gap-4 border-b border-brand-brown/15 pb-7">
        <div>
          <h1 className="break-all font-serif text-3xl font-semibold sm:text-4xl">
            {order.orderNumber}
          </h1>
          <p className="mt-2 text-sm text-brand-muted">
            Створено {formatOrderDate(order.placedAt)}
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-sm">{orderStatusLabels[order.status]}</p>
          <p className="font-serif text-3xl font-semibold">
            {formatOrderMoney(order.totalMinor / 100, order.currency)}
          </p>
        </div>
      </header>

      <div className="mt-7 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-brand-brown/15 bg-white p-5">
            <h2 className="font-serif text-2xl font-semibold">Склад замовлення</h2>
            <ul className="mt-4 divide-y divide-brand-brown/10">
              {order.items.map((item) => (
                <li key={item.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm">
                  <span>
                    <strong className="block">{item.productName}</strong>
                    <span className="text-brand-muted">
                      {item.quantity} шт. ×{' '}
                      {formatOrderMoney(item.unitPriceMinor / 100, item.currency)}
                    </span>
                  </span>
                  {item.sku && <span className="text-brand-muted">SKU {item.sku}</span>}
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-2 border-t border-brand-brown/10 pt-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt>Товари</dt>
                <dd>{formatOrderMoney(order.subtotalMinor / 100, order.currency)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>Знижка</dt>
                <dd>{formatOrderMoney(order.discountMinor / 100, order.currency)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>Доставка в замовленні</dt>
                <dd>{formatOrderMoney(order.shippingMinor / 100, order.currency)}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-brand-brown/10 pt-3 font-semibold">
                <dt>Разом</dt>
                <dd>{formatOrderMoney(order.totalMinor / 100, order.currency)}</dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-brand-brown/15 bg-white p-5">
            <h2 className="font-serif text-2xl font-semibold">Історія станів</h2>
            {order.events.length ? (
              <ol className="mt-4 space-y-3 border-l border-brand-brown/20 pl-4 text-sm">
                {order.events.map((event, index) => (
                  <li key={`${event.createdAt}-${index}`}>
                    <strong>
                      {event.action === 'confirmCodPayment'
                        ? 'Підтверджено отримання оплати'
                        : orderStatusLabels[event.toStatus]}
                    </strong>
                    <time dateTime={event.createdAt} className="ml-2 text-brand-muted">
                      {formatOrderDate(event.createdAt)}
                    </time>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-brand-muted">Подій обробки ще немає.</p>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-2xl border border-brand-brown/15 bg-white p-5 text-sm">
            <h2 className="font-serif text-2xl font-semibold">Покупець і доставка</h2>
            <dl className="mt-4 space-y-3 break-words">
              <div>
                <dt className="text-brand-muted">Email</dt>
                <dd>{order.contact.email}</dd>
              </div>
              {order.contact.phone && (
                <div>
                  <dt className="text-brand-muted">Телефон</dt>
                  <dd>{order.contact.phone}</dd>
                </div>
              )}
              {order.delivery && (
                <>
                  <div>
                    <dt className="text-brand-muted">Одержувач</dt>
                    <dd>
                      {order.delivery.firstName} {order.delivery.lastName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-brand-muted">Адреса</dt>
                    <dd>
                      {order.delivery.city}, {order.delivery.addressLine1}
                    </dd>
                  </div>
                  {order.delivery.trackingNumber && (
                    <div>
                      <dt className="text-brand-muted">Номер ЕН</dt>
                      <dd>{order.delivery.trackingNumber}</dd>
                      <dd>
                        <a
                          href="https://tracking.novaposhta.ua/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-brand-brown underline underline-offset-2"
                        >
                          Відкрити трекінг Нової пошти
                        </a>
                      </dd>
                    </div>
                  )}
                </>
              )}
            </dl>
          </section>
          <section className="rounded-2xl border border-brand-brown/15 bg-white p-5 text-sm">
            <h2 className="font-serif text-2xl font-semibold">Оплата</h2>
            <p className="mt-3">
              {order.payment ? paymentStatusLabels[order.payment.status] : 'Немає даних про оплату'}
            </p>
            <p className="mt-1 text-brand-muted">Доставка не підтверджує отримання оплати.</p>
            {order.payment?.paidAt && (
              <p className="mt-2 text-brand-muted">
                Отримано {formatOrderDate(order.payment.paidAt)}
              </p>
            )}
          </section>
          <OrderActions
            key={`${order.id}-${order.revision}`}
            orderId={order.id}
            revision={order.revision}
            status={order.status}
            paymentStatus={order.payment?.status ?? null}
            paymentMethod={order.payment?.method ?? null}
            currency={order.currency}
            totalMinor={order.totalMinor}
          />
        </aside>
      </div>
    </main>
  )
}
