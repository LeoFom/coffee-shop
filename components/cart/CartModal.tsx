'use client'
import Link from 'next/link'
import { useSelector } from 'react-redux'
import { useState } from 'react'
import { cartSelectors } from '@/store/cart/cartSelectors'
import ProductPhoto from '@/components/shop/ProductPhoto'
import { useRouter } from 'next/navigation'
import { removeCartItem, setCartItemQuantity } from '@/lib/features/api/cart/mutateCart'
import { toast } from 'sonner'
import type { CheckoutMode } from '@/lib/checkout/mode'

interface CartModalProps {
  isOpen: boolean
  onClose: () => void
  checkoutMode: CheckoutMode
}

export default function CartModal({ isOpen, onClose, checkoutMode }: CartModalProps) {
  const cartItems = useSelector(cartSelectors.getCartItems)
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const currency = cartItems[0]?.product.currency ?? 'UAH'
  const money = (value: number) =>
    new Intl.NumberFormat('uk-UA', { style: 'currency', currency }).format(value)

  const totalPrice = cartItems.reduce(
    (acc, item) => acc + Number(item.priceAtAdding) * item.quantity,
    0,
  )

  const handleRemoveCartItem = async (e: React.MouseEvent, id: string) => {
    e.preventDefault()

    if (busy) return
    setBusy(true)
    try {
      const result = await removeCartItem(id)
      if (result === 'unauthenticated') router.push('/auth/login')
      if (result === 'conflict') toast.error('Cart changed in another tab. Please review it.')
      if (result === 'error') toast.error('Cart is temporarily unavailable.')
    } finally {
      setBusy(false)
    }
  }

  const handleQuantity = async (id: string, quantity: number) => {
    if (busy) return
    setBusy(true)
    try {
      const result =
        quantity <= 0 ? await removeCartItem(id) : await setCartItemQuantity(id, quantity)
      if (result === 'unauthenticated') router.push('/auth/login')
      if (result === 'conflict') toast.error('Cart changed in another tab. Please review it.')
      if (result === 'error') toast.error('Cart is temporarily unavailable.')
    } finally {
      setBusy(false)
    }
  }

  if (!isOpen) return null

  return (
    <>
      <div className="fixed inset-0 bg-brand-brown/40 backdrop-blur-sm z-[60]" onClick={onClose} />

      <div className="fixed top-0 right-0 h-full w-full max-w-md bg-white shadow-2xl z-[70] flex flex-col transform transition-transform duration-300">
        <div className="flex items-center justify-between p-6 border-b border-brand-brown/10">
          <h2 className="font-serif font-bold text-2xl text-brand-brown">Your Cart</h2>
          <button onClick={onClose} className="text-brand-muted hover:text-brand-brown p-2">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M6 18L18 6M6 6l12 12"
              ></path>
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {cartItems?.length < 1 ? (
            <div className="text-center text-brand-muted mt-10">Your cart is empty.</div>
          ) : (
            cartItems?.map((item) => {
              return (
                <div key={item.id} className="flex gap-4 items-center">
                  <div className="relative w-20 h-20 bg-card-sand rounded-xl flex-shrink-0 flex items-center justify-center text-xs text-brand-brown/40">
                    <ProductPhoto
                      key={item.product?.imageUrl ?? 'none'}
                      src={item.product?.imageUrl}
                      alt={item.product?.name ?? 'Product'}
                      sizes="80px"
                    />
                  </div>

                  <div className="flex-1">
                    <h4 className="font-bold text-brand-brown leading-tight mb-1">
                      {item?.product?.name}
                    </h4>
                    <p className="text-brand-muted text-sm mb-2">
                      {money(Number(item.priceAtAdding))}
                    </p>

                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => handleQuantity(item.id, item.quantity - 1)}
                        disabled={busy}
                        className="w-7 h-7 rounded-full border border-brand-brown/20 flex items-center justify-center hover:bg-brand-brown/5 text-brand-brown"
                      >
                        -
                      </button>
                      <span className="text-sm font-medium w-4 text-center">{item.quantity}</span>
                      <button
                        onClick={() => handleQuantity(item.id, item.quantity + 1)}
                        disabled={busy}
                        className="w-7 h-7 rounded-full border border-brand-brown/20 flex items-center justify-center hover:bg-brand-brown/5 text-brand-brown"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col items-end justify-between h-full py-1">
                    <p className="font-bold text-brand-brown">
                      {money(Number(item.priceAtAdding) * item.quantity)}
                    </p>
                    <button
                      disabled={busy}
                      onClick={(e) => {
                        handleRemoveCartItem(e, item.id)
                      }}
                      className="text-sm text-red-400 hover:text-red-600 underline mt-3"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {cartItems.length > 0 && (
          <div className="p-6 border-t border-brand-brown/10 bg-brand-bg">
            <div className="flex justify-between items-center mb-6">
              <span className="text-brand-muted">Subtotal</span>
              <span className="font-serif font-bold text-2xl text-brand-brown">
                {money(totalPrice)}
              </span>
            </div>
            {checkoutMode !== 'disabled' ? (
              <>
                <Link
                  href="/checkout"
                  onClick={onClose}
                  className="block rounded-xl bg-brand-brown px-4 py-3 text-center font-semibold text-white"
                >
                  {checkoutMode === 'test' ? 'Тестове оформлення' : 'Оформити замовлення'}
                </Link>
                <p className="mt-2 text-sm text-brand-muted">
                  {checkoutMode === 'test'
                    ? 'Лише синтетичні дані.'
                    : 'Оплата товарів при отриманні. Доставка сплачується Новій пошті окремо.'}
                </p>
              </>
            ) : (
              <p className="text-sm text-brand-muted">Оформлення замовлень тимчасово недоступне.</p>
            )}
          </div>
        )}
      </div>
    </>
  )
}
