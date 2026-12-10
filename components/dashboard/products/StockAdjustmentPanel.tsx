'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import type { ProductDTO } from '@/lib/contracts/v1/schema'
import { adjustAdminStock } from '@/lib/products/admin-actions'
import DashboardButton from '@/components/dashboard/ui/DashboardButton'
import DashboardInput from '@/components/dashboard/ui/DashboardInput'
import DashboardTextarea from '@/components/dashboard/ui/DashboardTextarea'

export default function StockAdjustmentPanel({
  product,
  onClose,
}: {
  product?: ProductDTO
  onClose: () => void
}) {
  return product ? (
    <StockAdjustmentForm key={product.id} product={product} onClose={onClose} />
  ) : null
}

function StockAdjustmentForm({ product, onClose }: { product: ProductDTO; onClose: () => void }) {
  const router = useRouter()
  const [delta, setDelta] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const operation = useRef<{ fingerprint: string; id: string } | null>(null)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(delta)
    const cleanReason = reason.trim()
    if (
      !Number.isInteger(amount) ||
      amount === 0 ||
      Math.abs(amount) > 1_000_000 ||
      cleanReason.length < 3
    ) {
      setError('Enter a nonzero whole-unit change and a reason of at least 3 characters.')
      return
    }
    const fingerprint = JSON.stringify([product.id, amount, cleanReason])
    if (operation.current?.fingerprint !== fingerprint)
      operation.current = { fingerprint, id: crypto.randomUUID() }
    setBusy(true)
    setError('')
    try {
      const movement = await adjustAdminStock(product.id, {
        delta: amount,
        reason: cleanReason,
        operationId: operation.current.id,
      })
      toast.success(`Stock is now ${movement.balanceAfter}`)
      operation.current = null
      onClose()
      router.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Stock adjustment failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="stock-heading"
      >
        <h2 id="stock-heading" className="font-serif text-xl font-bold text-brand-brown">
          Adjust stock
        </h2>
        <p className="mt-1 text-sm text-brand-muted">
          {product.name} · current: {product.stockQuantity} units
        </p>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <label className="block space-y-1 text-sm text-brand-brown">
            Change in units (+/−)
            <DashboardInput
              value={delta}
              onChange={(event) => setDelta(event.target.value)}
              type="number"
              step={1}
              min={-1000000}
              max={1000000}
              required
            />
          </label>
          <label className="block space-y-1 text-sm text-brand-brown">
            Reason
            <DashboardTextarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              minLength={3}
              required
              rows={3}
            />
          </label>
          <p className="text-xs text-brand-muted">
            A retry with the same values uses the same operation ID, so stock will not change twice.
          </p>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <DashboardButton type="button" variant="secondary" onClick={onClose} disabled={busy}>
              Cancel
            </DashboardButton>
            <DashboardButton type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Apply adjustment'}
            </DashboardButton>
          </div>
        </form>
      </div>
    </div>
  )
}
