'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useDispatch } from 'react-redux'
import { useRouter } from 'next/navigation'
import MyContainer from '@/components/ui/MyContainer'
import ContactDetailsSection from '@/components/checkout/ContactDetailsSection'
import CommentSection from '@/components/checkout/CommentSection'
import { fetchWithAuth } from '@/lib/auth/fetchWithAuth'
import {
  apiError,
  cartDTO,
  checkoutCreateInput,
  checkoutReceiptDTO,
  quoteDTO,
  type CartDTO,
  type CheckoutCreateInput,
  type CheckoutReceiptDTO,
  type QuoteDTO,
} from '@/lib/contracts/v1/schema'
import {
  clearPendingCheckout,
  readPendingCheckout,
  savePendingCheckout,
  type PendingCheckout,
} from '@/lib/checkout/attempt'
import { setCartItems } from '@/store/cart/cartSlice'
import { initialCheckoutState } from '@/types/checkout.types'

type Phase =
  'checking' | 'idle' | 'quoting' | 'ready' | 'submitting' | 'unknown' | 'complete' | 'blocked'
type Lookup = 'found' | 'absent' | 'unavailable'
type Attempt = { key: string; payload: CheckoutCreateInput }

const testDelivery = {
  method: 'np_warehouse' as const,
  cityRef: 'synthetic-city',
  warehouseRef: 'synthetic-warehouse',
}
const money = (minor: number) =>
  new Intl.NumberFormat('uk-UA', { style: 'currency', currency: 'UAH' }).format(minor / 100)

export default function CheckoutClient({
  userId,
  testAdapterEnabled,
}: {
  userId: string
  testAdapterEnabled: boolean
}) {
  const router = useRouter()
  const dispatch = useDispatch()
  const [phase, setPhase] = useState<Phase>('checking')
  const [message, setMessage] = useState('')
  const [form, setForm] = useState(initialCheckoutState)
  const [cart, setCart] = useState<CartDTO | null>(null)
  const [quote, setQuote] = useState<QuoteDTO | null>(null)
  const [pending, setPending] = useState<PendingCheckout | null>(null)
  const [canRetrySame, setCanRetrySame] = useState(false)
  const [receipt, setReceipt] = useState<CheckoutReceiptDTO | null>(null)
  const attemptRef = useRef<Attempt | null>(null)
  const busyRef = useRef(false)

  const complete = useCallback(
    (value: CheckoutReceiptDTO) => {
      clearPendingCheckout(sessionStorage, userId)
      attemptRef.current = null
      setCanRetrySame(false)
      setPending(null)
      setReceipt(value)
      setPhase('complete')
      setMessage('Замовлення оформлено. Збережіть номер замовлення.')
      dispatch(setCartItems([]))
    },
    [dispatch, userId],
  )

  const lookup = useCallback(
    async (key: string): Promise<Lookup> => {
      try {
        const response = await fetchWithAuth(`/api/v1/checkout/requests/${key}`)
        if (response.status === 200) {
          const parsed = checkoutReceiptDTO.safeParse(await response.json())
          if (!parsed.success) return 'unavailable'
          complete(parsed.data)
          return 'found'
        }
        if (response.status === 404) return 'absent'
        if (response.status === 401) router.push('/auth/login')
      } catch {
        // A failed lookup cannot prove that a checkout did not commit.
      }
      return 'unavailable'
    },
    [complete, router],
  )

  const loadCart = useCallback(async (): Promise<CartDTO | null> => {
    try {
      const response = await fetchWithAuth('/api/v1/cart')
      if (response.status === 401) {
        router.push('/auth/login')
        return null
      }
      if (!response.ok) throw new Error('Cart unavailable')
      const parsed = cartDTO.parse(await response.json())
      setCart(parsed)
      return parsed
    } catch {
      setMessage('Кошик тимчасово недоступний. Спробуйте ще раз.')
      return null
    }
  }, [router])

  useEffect(() => {
    let active = true
    const initialize = async () => {
      if (!testAdapterEnabled) {
        setPhase('blocked')
        return
      }
      let stored
      try {
        stored = readPendingCheckout(sessionStorage, userId)
      } catch {
        if (active) {
          setPhase('blocked')
          setMessage('Сховище вкладки недоступне. Без нього неможливо безпечно відновити спробу.')
        }
        return
      }
      if (stored.kind === 'invalid') {
        if (active) {
          setPhase('blocked')
          setMessage(
            'Не вдалося прочитати попередню спробу. Нове оформлення заблоковано, щоб не створити дубль.',
          )
        }
        return
      }
      if (stored.kind === 'valid') {
        if (active) setPending(stored.value)
        const result = await lookup(stored.value.key)
        if (!active || result === 'found') return
        setPhase('unknown')
        setMessage(
          result === 'absent'
            ? 'Замовлення за збереженим ключем поки не знайдено. Перевірте статус ще раз або підготуйте контрольований повтор із тим самим ключем.'
            : 'Не вдалося перевірити попереднє замовлення. Не створюйте новий ключ.',
        )
        if (result === 'absent') await loadCart()
        return
      }
      await loadCart()
      if (active) setPhase('idle')
    }
    void initialize()
    return () => {
      active = false
    }
  }, [loadCart, lookup, testAdapterEnabled, userId])

  const checkAgain = async () => {
    if (!pending || busyRef.current) return
    busyRef.current = true
    setPhase('checking')
    const result = await lookup(pending.key)
    if (result !== 'found') {
      setPhase('unknown')
      setMessage(
        result === 'absent'
          ? 'Замовлення поки не знайдено. Ключ збережено.'
          : 'Перевірка недоступна. Ключ збережено.',
      )
    }
    busyRef.current = false
  }

  const prepareQuote = async () => {
    if (!testAdapterEnabled || busyRef.current) return
    busyRef.current = true
    setPhase('quoting')
    setMessage('')
    if (pending) {
      const result = await lookup(pending.key)
      if (result !== 'absent') {
        if (result === 'unavailable') {
          setPhase('unknown')
          setMessage('Спочатку перевірте попередню спробу. Ключ збережено.')
        }
        busyRef.current = false
        return
      }
    }
    const latestCart = await loadCart()
    if (!latestCart || latestCart.items.length === 0) {
      setPhase(pending ? 'unknown' : 'idle')
      setMessage('Кошик порожній або недоступний. Перевірте його перед оформленням.')
      busyRef.current = false
      return
    }
    try {
      const response = await fetchWithAuth('/api/v1/checkout/quotes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ cartRevision: latestCart.revision, delivery: testDelivery }),
      })
      if (!response.ok) throw new Error(`Quote unavailable: ${response.status}`)
      const nextQuote = quoteDTO.parse(await response.json())
      setQuote(nextQuote)
      if (pending) {
        const updated = { ...pending, quoteId: nextQuote.id }
        savePendingCheckout(sessionStorage, userId, updated)
        setPending(updated)
      }
      setPhase('ready')
    } catch {
      setPhase(pending ? 'unknown' : 'idle')
      setMessage('Не вдалося отримати актуальну суму. Дані замовлення не надіслано.')
    } finally {
      busyRef.current = false
    }
  }

  const sendAttempt = async (attempt: Attempt) => {
    setPhase('submitting')
    try {
      const response = await fetchWithAuth('/api/v1/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': attempt.key },
        body: JSON.stringify(attempt.payload),
      })
      if (response.ok) {
        const parsed = checkoutReceiptDTO.safeParse(await response.json())
        if (parsed.success) {
          complete(parsed.data)
          return
        }
      } else if (response.status === 400 || response.status === 409 || response.status === 422) {
        const parsed = apiError.safeParse(await response.json().catch(() => null))
        if (parsed.success && parsed.data.error.code !== 'IDEMPOTENCY_CONFLICT') {
          clearPendingCheckout(sessionStorage, userId)
          attemptRef.current = null
          setCanRetrySame(false)
          setPending(null)
          setQuote(null)
          setPhase('idle')
          setMessage('Дані або ціна змінилися. Отримайте нову суму й підтвердьте її знову.')
          return
        }
      } else if (response.status === 401) router.push('/auth/login')
    } catch {
      // The server may have committed even if the response was lost.
    }
    const result = await lookup(attempt.key)
    if (result !== 'found') {
      setPhase('unknown')
      setMessage(
        'Результат невідомий. Ключ збережено. Перевірте статус або повторіть цей самий запит.',
      )
    }
  }

  const submit = async () => {
    if (phase !== 'ready' || !quote || busyRef.current) return
    const phone = form.contact.phone.replace(/[\s()-]/g, '')
    const parsed = checkoutCreateInput.safeParse({
      quoteId: quote.id,
      contact: {
        firstName: form.contact.firstName,
        lastName: form.contact.lastName,
        phone: phone.startsWith('380') ? `+${phone}` : phone,
        ...(form.contact.email.trim() ? { email: form.contact.email.trim() } : {}),
      },
      delivery: testDelivery,
      paymentMethod: 'cash_on_delivery',
      ...(form.comment.trim() ? { comment: form.comment.trim() } : {}),
    })
    if (!parsed.success) {
      setMessage('Перевірте ім’я, прізвище, телефон у форматі +380… та email.')
      return
    }
    const key = pending?.key ?? crypto.randomUUID()
    const stored: PendingCheckout = { version: 1, key, quoteId: quote.id }
    try {
      savePendingCheckout(sessionStorage, userId, stored)
    } catch {
      setPhase('blocked')
      setMessage('Не вдалося зберегти ключ спроби. Замовлення не надіслано.')
      return
    }
    const attempt = { key, payload: parsed.data }
    attemptRef.current = attempt
    setCanRetrySame(true)
    setPending(stored)
    busyRef.current = true
    await sendAttempt(attempt)
    busyRef.current = false
  }

  const retrySame = async () => {
    if (phase !== 'unknown' || !attemptRef.current || busyRef.current) return
    busyRef.current = true
    await sendAttempt(attemptRef.current)
    busyRef.current = false
  }

  return (
    <main className="min-h-screen bg-brand-bg pt-32 pb-24">
      <MyContainer>
        <h1 className="mb-4 font-serif text-4xl font-bold text-brand-brown">
          Оформлення замовлення
        </h1>
        {!testAdapterEnabled ? (
          <p role="status" className="rounded-2xl bg-white p-6 text-brand-brown">
            Оформлення тимчасово недоступне до підключення перевірки доставки Новою поштою.
          </p>
        ) : (
          <div className="grid gap-8 lg:grid-cols-[1fr_24rem]">
            <div className="space-y-6">
              {phase !== 'complete' ? (
                <>
                  <ContactDetailsSection
                    data={form.contact}
                    onChange={(contact) => setForm((current) => ({ ...current, contact }))}
                  />
                  <CommentSection
                    value={form.comment}
                    onChange={(comment) => setForm((current) => ({ ...current, comment }))}
                  />
                  <section className="rounded-2xl border border-brand-brown/10 bg-white p-6">
                    <h2 className="mb-2 font-serif text-xl font-bold text-brand-brown">
                      Доставка й оплата
                    </h2>
                    <p>Тестове відділення Нової пошти · Оплата при отриманні</p>
                    <p className="mt-2 text-sm text-brand-muted">
                      Доставку отримувач оплачує перевізнику окремо.
                    </p>
                  </section>
                </>
              ) : null}
              {message ? (
                <p
                  role="status"
                  aria-live="polite"
                  className="rounded-xl bg-white p-4 text-brand-brown"
                >
                  {message}
                </p>
              ) : null}
              {phase === 'unknown' && pending ? (
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    data-testid="checkout-check-status"
                    onClick={() => void checkAgain()}
                    className="rounded-xl border border-brand-brown px-4 py-3"
                  >
                    Перевірити статус
                  </button>
                  {canRetrySame ? (
                    <button
                      type="button"
                      data-testid="checkout-retry-same"
                      onClick={() => void retrySame()}
                      className="rounded-xl bg-brand-brown px-4 py-3 text-white"
                    >
                      Повторити той самий запит
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="checkout-prepare-repeat"
                      onClick={() => void prepareQuote()}
                      className="rounded-xl bg-brand-brown px-4 py-3 text-white"
                    >
                      Підготувати повтор із тим самим ключем
                    </button>
                  )}
                </div>
              ) : null}
            </div>
            <aside className="h-fit rounded-2xl border border-brand-brown/10 bg-white p-6">
              <h2 className="mb-5 font-serif text-xl font-bold text-brand-brown">
                Ваше замовлення
              </h2>
              {receipt ? (
                <div data-testid="checkout-receipt" className="space-y-2">
                  <p>
                    Номер: <strong>{receipt.orderNumber}</strong>
                  </p>
                  <p>
                    Разом: <strong>{money(receipt.totalMinor)}</strong>
                  </p>
                  <p>Оплата при отриманні</p>
                </div>
              ) : (
                <>
                  <ul className="mb-4 space-y-2 text-sm">
                    {(quote?.items ?? cart?.items ?? []).map((item) => (
                      <li key={item.productId} className="flex justify-between gap-3">
                        <span>
                          {'productName' in item ? item.productName : item.product?.name} ×{' '}
                          {item.quantity}
                        </span>
                        <span>
                          {money(
                            'lineTotalMinor' in item
                              ? item.lineTotalMinor
                              : item.unitPriceMinor * item.quantity,
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mb-4 font-bold">
                    Разом: {quote ? money(quote.totalMinor) : 'Потрібне актуальне підтвердження'}
                  </p>
                  {phase === 'idle' ? (
                    <button
                      type="button"
                      data-testid="checkout-quote"
                      onClick={() => void prepareQuote()}
                      disabled={!cart?.items.length}
                      className="w-full rounded-xl bg-brand-brown px-4 py-3 text-white disabled:opacity-50"
                    >
                      Отримати актуальну суму
                    </button>
                  ) : null}
                  {phase === 'ready' ? (
                    <button
                      type="button"
                      data-testid="checkout-submit"
                      onClick={() => void submit()}
                      className="w-full rounded-xl bg-brand-brown px-4 py-3 text-white"
                    >
                      Підтвердити замовлення
                    </button>
                  ) : null}
                  {phase === 'checking' || phase === 'quoting' || phase === 'submitting' ? (
                    <p role="status">Перевіряємо замовлення…</p>
                  ) : null}
                </>
              )}
            </aside>
          </div>
        )}
      </MyContainer>
    </main>
  )
}
