import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth/requireUser'
import { orderIdParam } from '@/lib/contracts/v1/schema'
import { getCustomerOrder } from '@/lib/orders/customer-data'
import { formatOrderMoney } from '@/lib/orders/format-money'
import { formatOrderDate, orderStatusLabels, paymentStatusLabels } from '@/lib/orders/status'

export const metadata: Metadata = { title: 'Деталі замовлення | Coffeo' }

const actionLabels: Record<string, string> = {
  accept: 'Замовлення прийнято в роботу',
  ship: 'Замовлення відправлено',
  deliver: 'Доставку завершено',
  cancel: 'Замовлення скасовано',
  confirmCodPayment: 'Підтверджено отримання оплати',
}

export default async function CustomerOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const parsed = orderIdParam.safeParse(await params)
  if (!parsed.success) notFound()
  await requireUser(`/orders/${parsed.data.id}`)
  const result = await getCustomerOrder(parsed.data.id)
  if (!result.ok && result.status === 404) notFound()
  if (!result.ok)
    return (
      <main
        className="mx-auto min-h-[65vh] max-w-5xl px-4 py-12 text-brand-brown sm:px-6"
        role="alert"
      >
        <h1 className="font-serif text-3xl">Не вдалося завантажити замовлення</h1>
        <p className="mt-3 text-brand-muted">Оновіть сторінку через кілька секунд.</p>
        <Link href="/orders" className="mt-5 inline-block underline">
          До моїх замовлень
        </Link>
      </main>
    )

  const order = result.data.data
  return (
    <main className="mx-auto min-h-[65vh] max-w-5xl px-4 pb-20 pt-10 text-brand-brown sm:px-6">
      <Link href="/orders" className="text-sm text-brand-muted underline underline-offset-4">
        Усі мої замовлення
      </Link>
      <header className="mt-5 flex flex-wrap items-end justify-between gap-4 border-b border-brand-brown/15 pb-7">
        <div>
          <h1 className="break-all font-serif text-3xl font-semibold sm:text-4xl">
            Замовлення {order.orderNumber}
          </h1>
          <p className="mt-2 text-sm text-brand-muted">
            Оформлено {formatOrderDate(order.placedAt)}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-sm">{orderStatusLabels[order.status]}</p>
          <p className="font-serif text-3xl font-semibold">
            {formatOrderMoney(order.totalMinor / 100, order.currency)}
          </p>
        </div>
      </header>

      <div className="mt-7 grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-brand-brown/15 bg-white p-5">
            <h2 className="font-serif text-2xl font-semibold">Склад і сума</h2>
            <ul className="mt-4 divide-y divide-brand-brown/10">
              {order.items.map((item) => (
                <li key={item.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm">
                  <div>
                    <strong className="block">{item.productName}</strong>
                    <span className="text-brand-muted">
                      {item.quantity} шт. ×{' '}
                      {formatOrderMoney(item.unitPriceMinor / 100, item.currency)}
                    </span>
                    {item.weightGrams && (
                      <span className="ml-2 text-brand-muted">· {item.weightGrams} г</span>
                    )}
                  </div>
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
                <dt>Доставка в сумі замовлення</dt>
                <dd>{formatOrderMoney(order.shippingMinor / 100, order.currency)}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-brand-brown/10 pt-3 font-semibold">
                <dt>Сума замовлення</dt>
                <dd>{formatOrderMoney(order.totalMinor / 100, order.currency)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-brand-muted">
              Вартість перевезення може сплачуватися перевізнику окремо.
            </p>
          </section>

          <section className="rounded-2xl border border-brand-brown/15 bg-white p-5">
            <h2 className="font-serif text-2xl font-semibold">Перебіг замовлення</h2>
            <ol className="mt-4 space-y-3 border-l border-brand-brown/20 pl-4 text-sm">
              <li>
                <strong>Замовлення оформлено</strong>
                <time dateTime={order.placedAt} className="ml-2 text-brand-muted">
                  {formatOrderDate(order.placedAt)}
                </time>
              </li>
              {order.events.map((event, index) => (
                <li key={`${event.createdAt}-${index}`}>
                  <strong>{actionLabels[event.action] ?? orderStatusLabels[event.toStatus]}</strong>
                  <time dateTime={event.createdAt} className="ml-2 text-brand-muted">
                    {formatOrderDate(event.createdAt)}
                  </time>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-2xl border border-brand-brown/15 bg-white p-5 text-sm">
            <h2 className="font-serif text-2xl font-semibold">Доставка</h2>
            {order.delivery ? (
              <dl className="mt-4 space-y-3 break-words">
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
                    {order.delivery.addressLine2 ? `, ${order.delivery.addressLine2}` : ''}
                  </dd>
                </div>
                {order.delivery.trackingNumber && (
                  <div>
                    <dt className="text-brand-muted">Номер накладної</dt>
                    <dd className="font-medium">{order.delivery.trackingNumber}</dd>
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
              </dl>
            ) : (
              <p className="mt-3 text-brand-muted">Дані доставки недоступні.</p>
            )}
          </section>

          <section className="rounded-2xl border border-brand-brown/15 bg-white p-5 text-sm">
            <h2 className="font-serif text-2xl font-semibold">Оплата</h2>
            {order.payment ? (
              <>
                <p className="mt-3 font-medium">{paymentStatusLabels[order.payment.status]}</p>
                <p className="mt-1 text-brand-muted">
                  {order.payment.method === 'Cash'
                    ? 'Оплата при отриманні'
                    : `Спосіб: ${order.payment.method}`}
                </p>
                {order.payment.paidAt && (
                  <p className="mt-2 text-brand-muted">
                    Отримано {formatOrderDate(order.payment.paidAt)}
                  </p>
                )}
              </>
            ) : (
              <p className="mt-3 text-brand-muted">Дані оплати недоступні.</p>
            )}
            {order.status === 'Delivered' && order.payment?.status === 'Pending' && (
              <p className="mt-3 text-brand-muted">
                Доставка завершена, але отримання коштів магазином ще не підтверджено.
              </p>
            )}
          </section>
        </aside>
      </div>
    </main>
  )
}
