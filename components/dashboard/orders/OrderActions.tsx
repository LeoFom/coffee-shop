'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { z } from 'zod'
import { apiError, orderTransitionInput, orderTransitionResponse } from '@/lib/contracts/v1/schema'
import { fetchWithAuth } from '@/lib/auth/fetchWithAuth'
import { formatOrderMoney } from '@/lib/orders/format-money'

type Action = z.infer<typeof orderTransitionInput>['action']
type Attempt = z.infer<typeof orderTransitionInput>

const labels: Record<Action, string> = {
  accept: 'Прийняти в роботу',
  cancel: 'Скасувати',
  ship: 'Позначити відправленим',
  deliver: 'Позначити доставленим',
  confirmCodPayment: 'Підтвердити отримання оплати',
}

export default function OrderActions({
  orderId,
  revision,
  status,
  paymentStatus,
  paymentMethod,
  currency,
  totalMinor,
}: {
  orderId: string
  revision: number
  status: string
  paymentStatus: string | null
  paymentMethod: string | null
  currency: string
  totalMinor: number
}) {
  const router = useRouter()
  const [action, setAction] = useState<Action | null>(null)
  const [reason, setReason] = useState('')
  const [trackingNumber, setTrackingNumber] = useState('')
  const [received, setReceived] = useState(false)
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [done, setDone] = useState(false)

  const allowed: Action[] =
    status === 'Pending'
      ? ['accept', 'cancel']
      : status === 'Processing'
        ? ['ship', 'cancel']
        : status === 'Shipped'
          ? ['deliver']
          : status === 'Delivered' &&
              paymentStatus === 'Pending' &&
              paymentMethod === 'Cash' &&
              currency === 'UAH' &&
              totalMinor > 0
            ? ['confirmCodPayment']
            : []

  async function send(input: Attempt) {
    setBusy(true)
    setMessage('')
    let response: Response
    try {
      response = await fetchWithAuth(`/api/v1/admin/orders/${orderId}/actions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      })
    } catch {
      setBusy(false)
      setMessage('Невідомий результат. Перевірте стан замовлення або повторіть ту саму дію.')
      return
    }
    if (response.ok) {
      const body: unknown = await response.json().catch(() => null)
      if (!orderTransitionResponse.safeParse(body).success) {
        setMessage('Результат не підтверджено. Перевірте стан або повторіть ту саму дію.')
      } else {
        setAttempt(null)
        setAction(null)
        setDone(true)
        setMessage(
          input.action === 'confirmCodPayment'
            ? 'Отримання повної оплати підтверджено.'
            : 'Стан замовлення оновлено.',
        )
        router.refresh()
      }
    } else if (response.status === 409) {
      setAttempt(null)
      setMessage('Замовлення вже змінилося. Оновіть сторінку та перевірте його стан.')
      router.refresh()
    } else if (response.status === 503) {
      setMessage('Сервер тимчасово недоступний. Повторіть цю саму дію або перевірте стан.')
    } else {
      const body: unknown = await response.json().catch(() => null)
      const parsed = apiError.safeParse(body)
      setAttempt(null)
      setMessage(
        response.status === 403
          ? 'Немає доступу до цієї дії.'
          : parsed.success && parsed.data.error.code === 'DELIVERY_INCOMPLETE'
            ? 'Для відправлення потрібні повні дані Нової пошти.'
            : 'Дію не виконано. Перевірте дані та поточний стан замовлення.',
      )
    }
    setBusy(false)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!action || busy || attempt || done) return
    if (action === 'confirmCodPayment' && !received) {
      setMessage('Підтвердьте, що гроші фактично надійшли магазину.')
      return
    }
    const input = orderTransitionInput.safeParse({
      action,
      operationId: crypto.randomUUID(),
      expectedRevision: revision,
      ...(action === 'cancel' ? { reason: reason.trim() } : {}),
      ...(action === 'ship' ? { trackingNumber: trackingNumber.trim() } : {}),
      ...(action === 'confirmCodPayment' ? { amountMinor: totalMinor } : {}),
    })
    if (!input.success) {
      setMessage(
        action === 'cancel'
          ? 'Вкажіть причину щонайменше з 3 символів.'
          : action === 'confirmCodPayment'
            ? 'Сума оплати недоступна. Оновіть замовлення.'
            : 'Номер ЕН має містити 14 цифр.',
      )
      return
    }
    setAttempt(input.data)
    void send(input.data)
  }

  return (
    <section
      aria-labelledby="order-actions-title"
      className="rounded-2xl border border-brand-brown/15 bg-white p-5"
    >
      <h2 id="order-actions-title" className="font-serif text-2xl font-semibold">
        Дії з замовленням
      </h2>
      {allowed.length === 0 ? (
        <p className="mt-3 text-sm text-brand-muted">Доступних дій для цього замовлення немає.</p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            {allowed.map((option) => (
              <button
                key={option}
                type="button"
                disabled={busy || !!attempt || done}
                onClick={() => {
                  setAction(option)
                  setReceived(false)
                  setMessage('')
                }}
                className={`rounded-xl border px-4 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-brown disabled:opacity-50 ${action === option ? 'border-brand-brown bg-brand-brown text-white' : 'border-brand-brown/25 bg-white'}`}
              >
                {labels[option]}
              </button>
            ))}
          </div>
          {action && (
            <form onSubmit={submit} className="mt-5 space-y-4 border-t border-brand-brown/10 pt-5">
              {action === 'cancel' && (
                <label className="block text-sm font-medium">
                  Причина скасування
                  <textarea
                    required
                    minLength={3}
                    maxLength={500}
                    value={reason}
                    disabled={busy || !!attempt || done}
                    onChange={(event) => setReason(event.target.value)}
                    className="mt-2 min-h-24 w-full rounded-xl border border-brand-brown/25 p-3 font-normal focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-brown"
                  />
                </label>
              )}
              {action === 'ship' && (
                <label className="block text-sm font-medium">
                  Номер експрес-накладної Нової пошти
                  <input
                    required
                    inputMode="numeric"
                    pattern="[0-9]{14}"
                    maxLength={14}
                    value={trackingNumber}
                    disabled={busy || !!attempt || done}
                    onChange={(event) => setTrackingNumber(event.target.value)}
                    className="mt-2 block h-11 w-full rounded-xl border border-brand-brown/25 px-3 font-normal focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-brown"
                  />
                  <span className="mt-1 block font-normal text-brand-muted">
                    Введіть номер уже оформленої накладної.
                  </span>
                </label>
              )}
              {action === 'confirmCodPayment' && (
                <label className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
                  <input
                    type="checkbox"
                    required
                    checked={received}
                    disabled={busy || !!attempt || done}
                    onChange={(event) => setReceived(event.target.checked)}
                    className="mt-1"
                  />
                  <span>
                    Підтверджую, що магазин фактично отримав повну суму{' '}
                    <strong>{formatOrderMoney(totalMinor / 100, currency)}</strong>. Статус доставки
                    сам собою не підтверджує оплату.
                  </span>
                </label>
              )}
              <button
                type="submit"
                disabled={busy || !!attempt || done}
                className="rounded-xl bg-brand-brown px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy ? 'Зберігаємо…' : labels[action]}
              </button>
            </form>
          )}
          {attempt && !busy && (
            <div className="mt-4 flex flex-wrap gap-3 text-sm">
              <button
                type="button"
                onClick={() => void send(attempt)}
                className="rounded-xl border border-brand-brown px-4 py-2 font-medium"
              >
                Повторити ту саму дію
              </button>
              <button
                type="button"
                onClick={() => router.refresh()}
                className="underline underline-offset-4"
              >
                Перевірити стан
              </button>
            </div>
          )}
        </>
      )}
      {message && (
        <p role="status" aria-live="polite" className="mt-4 text-sm">
          {message}
        </p>
      )}
    </section>
  )
}
