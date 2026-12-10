'use client'

import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useRouter } from 'next/navigation'
import { ZodError } from 'zod'
import { toast } from 'sonner'
import type { ProductDTO } from '@/lib/contracts/v1/schema'
import { createAdminProduct, patchAdminProduct } from '@/lib/products/admin-actions'
import {
  emptyProductForm,
  formToCreate,
  formToPatch,
  productFormFromDTO,
  type ProductFormValues,
} from '@/lib/products/admin-form'
import DashboardButton from '@/components/dashboard/ui/DashboardButton'
import DashboardInput from '@/components/dashboard/ui/DashboardInput'
import DashboardSelect from '@/components/dashboard/ui/DashboardSelect'
import DashboardTextarea from '@/components/dashboard/ui/DashboardTextarea'

type Props = { open: boolean; editingProduct?: ProductDTO; onClose: () => void }
const label = 'block space-y-1 text-sm font-medium text-brand-brown'

function message(error: unknown): string {
  if (error instanceof ZodError)
    return error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')
  return error instanceof Error ? error.message : 'Unable to save product'
}

export default function ProductFormPanel({ open, editingProduct, onClose }: Props) {
  return open ? (
    <ProductEditor
      key={editingProduct?.id ?? 'new'}
      editingProduct={editingProduct}
      onClose={onClose}
    />
  ) : null
}

function ProductEditor({ editingProduct, onClose }: Omit<Props, 'open'>) {
  const router = useRouter()
  const [error, setError] = useState('')
  const { register, handleSubmit, control, formState } = useForm<ProductFormValues>({
    defaultValues: editingProduct ? productFormFromDTO(editingProduct) : emptyProductForm(),
  })
  const category = useWatch({ control, name: 'category' })

  const onSubmit = handleSubmit(async (values) => {
    setError('')
    if (
      editingProduct?.coffeeDetails &&
      values.category !== 'Coffee' &&
      !window.confirm('Changing category will remove this product’s coffee details. Continue?')
    )
      return
    try {
      if (editingProduct)
        await patchAdminProduct(editingProduct.id, formToPatch(values, editingProduct))
      else await createAdminProduct(formToCreate(values))
      toast.success(editingProduct ? 'Product updated' : 'Product created')
      onClose()
      router.refresh()
    } catch (cause) {
      const detail = message(cause)
      setError(detail)
      toast.error(detail)
    }
  })

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" role="presentation">
      <button
        className="absolute inset-0"
        type="button"
        aria-label="Close editor"
        onClick={onClose}
      />
      <div
        className="relative flex h-full w-full max-w-2xl flex-col bg-brand-bg shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-editor-heading"
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose()
        }}
      >
        <div className="flex items-start justify-between border-b border-brand-brown/10 bg-white px-6 py-5">
          <div>
            <h2
              id="product-editor-heading"
              className="font-serif text-2xl font-bold text-brand-brown"
            >
              {editingProduct ? 'Edit product' : 'Create product'}
            </h2>
            <p className="mt-1 text-sm text-brand-muted">
              One product represents one sellable SKU.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="text-2xl text-brand-brown"
          >
            ×
          </button>
        </div>
        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
            <section className="grid gap-4 sm:grid-cols-2">
              <label className={`${label} sm:col-span-2`}>
                Name
                <DashboardInput
                  {...register('name', { required: true })}
                  maxLength={160}
                  autoFocus
                  required
                />
              </label>
              <label className={label}>
                SKU
                <DashboardInput
                  {...register('sku')}
                  maxLength={64}
                  placeholder="Optional unique code"
                />
              </label>
              <label className={label}>
                Category
                <DashboardSelect {...register('category')}>
                  <option value="Coffee">Coffee</option>
                  <option value="Equipment">Equipment</option>
                  <option value="Merchandise">Merchandise</option>
                </DashboardSelect>
              </label>
              <label className={`${label} sm:col-span-2`}>
                Description
                <DashboardTextarea {...register('description')} maxLength={10000} rows={3} />
              </label>
            </section>

            <section className="grid gap-4 border-t border-brand-brown/10 pt-5 sm:grid-cols-2">
              <label className={label}>
                Price, UAH
                <DashboardInput
                  {...register('price')}
                  inputMode="decimal"
                  placeholder="345.00"
                  required={!editingProduct || editingProduct.currency === 'UAH'}
                />
              </label>
              {editingProduct?.currency !== 'UAH' && editingProduct && (
                <p className="self-end text-sm text-brand-muted">
                  Current price: {editingProduct.priceMinor / 100} {editingProduct.currency}. Leave
                  blank to retain it, or enter a new UAH price. No automatic conversion.
                </p>
              )}
              {!editingProduct ? (
                <label className={label}>
                  Initial stock, units
                  <DashboardInput
                    {...register('initialStockQuantity')}
                    type="number"
                    min={0}
                    max={1000000}
                    step={1}
                    required
                  />
                </label>
              ) : (
                <p className="self-end text-sm text-brand-muted">
                  Current stock: {editingProduct.stockQuantity}. Use “Adjust stock” in the product
                  table to change it with a reason.
                </p>
              )}
              <label className="flex items-center gap-2 text-sm text-brand-brown sm:col-span-2">
                <input type="checkbox" {...register('isActive')} /> Active in public catalog
              </label>
              {editingProduct && (
                <p className="text-sm text-brand-muted sm:col-span-2">
                  Member discount: {editingProduct.memberDiscountPercent}% (read only; promotion
                  rules are a later task).
                </p>
              )}
            </section>

            {category === 'Coffee' && (
              <section className="grid gap-4 border-t border-brand-brown/10 pt-5 sm:grid-cols-2">
                <h3 className="font-serif text-lg font-semibold text-brand-brown sm:col-span-2">
                  Coffee details
                </h3>
                <label className={label}>
                  Coffee type
                  <DashboardSelect {...register('coffeeType')}>
                    <option value="Beans">Beans</option>
                    <option value="Ground">Ground</option>
                    <option value="Drip">Drip</option>
                    <option value="Capsules">Capsules</option>
                  </DashboardSelect>
                </label>
                <label className={label}>
                  Roast
                  <DashboardSelect {...register('roast')}>
                    <option value="">Not specified</option>
                    <option value="Light">Light</option>
                    <option value="Medium">Medium</option>
                    <option value="Dark">Dark</option>
                  </DashboardSelect>
                </label>
                <label className={label}>
                  Weight, grams
                  <DashboardInput
                    {...register('weightGrams')}
                    type="number"
                    min={1}
                    max={100000}
                    step={1}
                  />
                </label>
                <label className={label}>
                  Processing method
                  <DashboardSelect {...register('processingMethod')}>
                    <option value="">Not specified</option>
                    <option value="Washed">Washed</option>
                    <option value="Natural">Natural</option>
                    <option value="Honey">Honey</option>
                    <option value="Anaerobic">Anaerobic</option>
                    <option value="SemiWashed">Semi washed</option>
                  </DashboardSelect>
                </label>
                {(['originCountry', 'region', 'farm', 'processingStation', 'variety'] as const).map(
                  (field) => (
                    <label key={field} className={label}>
                      {
                        (
                          {
                            originCountry: 'Country',
                            region: 'Region',
                            farm: 'Farm',
                            processingStation: 'Processing station',
                            variety: 'Variety',
                          } as const
                        )[field]
                      }
                      <DashboardInput {...register(field)} maxLength={120} />
                    </label>
                  ),
                )}
                {(['altitudeMin', 'altitudeMax', 'arabicaPercent', 'robustaPercent'] as const).map(
                  (field) => (
                    <label key={field} className={label}>
                      {
                        (
                          {
                            altitudeMin: 'Altitude min, m',
                            altitudeMax: 'Altitude max, m',
                            arabicaPercent: 'Arabica %',
                            robustaPercent: 'Robusta %',
                          } as const
                        )[field]
                      }
                      <DashboardInput
                        {...register(field)}
                        type="number"
                        min={0}
                        max={field.startsWith('altitude') ? 10000 : 100}
                        step={1}
                      />
                    </label>
                  ),
                )}
                <label className={label}>
                  SCA score (0–100)
                  <DashboardInput
                    {...register('scaScore')}
                    inputMode="decimal"
                    placeholder="86.50"
                  />
                </label>
                <label className={label}>
                  Roast date
                  <DashboardInput {...register('roastDate')} type="date" />
                </label>
                <label className={`${label} sm:col-span-2`}>
                  Flavor notes, comma separated
                  <DashboardInput {...register('flavorNotes')} placeholder="Chocolate, caramel" />
                </label>
                <label className={`${label} sm:col-span-2`}>
                  Brewing methods, comma separated
                  <DashboardInput
                    {...register('brewingMethods')}
                    placeholder="Espresso, V60, Aeropress"
                  />
                </label>
              </section>
            )}

            <section className="space-y-2 border-t border-brand-brown/10 pt-5">
              <label className={label}>
                Photo HTTPS URL
                <DashboardInput
                  {...register('imageUrl')}
                  type="url"
                  maxLength={2048}
                  placeholder="https://approved-host.example/photo.webp"
                />
              </label>
              <p className="text-xs text-brand-muted">
                Only hosts approved by the API are accepted. Leave empty for a placeholder; no file
                upload is configured.
              </p>
            </section>
            {error && (
              <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {error}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-3 border-t border-brand-brown/10 bg-white p-5">
            <DashboardButton type="button" variant="secondary" onClick={onClose}>
              Cancel
            </DashboardButton>
            <DashboardButton type="submit" disabled={formState.isSubmitting}>
              {formState.isSubmitting ? 'Saving…' : 'Save product'}
            </DashboardButton>
          </div>
        </form>
      </div>
    </div>
  )
}
