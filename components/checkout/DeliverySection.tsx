'use client'

import { useCallback } from 'react'
import { deliveryCitiesResponse, deliveryWarehousesResponse } from '@/lib/contracts/v1/schema'
import type { CheckoutFormState } from '@/types/checkout.types'
import SearchableSelect, { type SearchableOption } from './SearchableSelect'

type Delivery = CheckoutFormState['delivery']
type Method = 'np_warehouse' | 'np_postomat'

async function cities(query: string, signal: AbortSignal): Promise<SearchableOption[]> {
  const response = await fetch(`/api/v1/delivery/cities?${new URLSearchParams({ query })}`, {
    signal,
  })
  if (!response.ok) throw new Error('Delivery cities unavailable')
  return deliveryCitiesResponse
    .parse(await response.json())
    .data.filter((row) => row.deliveryCityRef)
    .map((row) => ({
      ref: row.settlementRef,
      cityRef: row.deliveryCityRef ?? undefined,
      label: row.label,
      sublabel: [row.region, row.area].filter(Boolean).join(', '),
    }))
}

export default function DeliverySection({
  data,
  onChange,
}: {
  data: Delivery
  onChange: (data: Delivery) => void
}) {
  const cityRef = data.city?.cityRef
  const warehouses = useCallback(
    async (query: string, signal: AbortSignal): Promise<SearchableOption[]> => {
      if (!cityRef) return []
      const params = new URLSearchParams({ cityRef, method: data.method })
      if (query) params.set('query', query)
      const response = await fetch(`/api/v1/delivery/warehouses?${params}`, { signal })
      if (!response.ok) throw new Error('Delivery locations unavailable')
      return deliveryWarehousesResponse.parse(await response.json()).data.map((row) => ({
        ref: row.ref,
        label: row.label,
        sublabel: row.shortAddress ?? undefined,
      }))
    },
    [cityRef, data.method],
  )

  return (
    <section className="rounded-2xl border border-brand-brown/10 bg-white p-6 md:p-8">
      <h2 className="mb-5 font-serif text-xl font-bold text-brand-brown">Доставка Новою поштою</h2>
      <div className="mb-5 flex flex-wrap gap-3" role="group" aria-label="Спосіб доставки">
        {(
          [
            ['np_warehouse', 'У відділення'],
            ['np_postomat', 'У поштомат'],
          ] as const
        ).map(([method, label]) => (
          <button
            key={method}
            type="button"
            aria-pressed={data.method === method}
            onClick={() =>
              onChange({ ...data, method: method as Method, city: null, warehouse: null })
            }
            className={`rounded-xl border px-4 py-3 text-sm ${data.method === method ? 'border-brand-brown bg-brand-brown text-white' : 'border-brand-brown/20'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SearchableSelect
          label="Місто *"
          placeholder="Почніть вводити назву"
          value={
            data.city
              ? { ref: data.city.ref, cityRef: data.city.cityRef, label: data.city.name ?? '' }
              : null
          }
          onSelect={(option) =>
            onChange({
              ...data,
              city: option
                ? { ref: option.ref, cityRef: option.cityRef ?? '', name: option.label }
                : null,
              warehouse: null,
            })
          }
          fetchOptions={cities}
        />
        <SearchableSelect
          label={data.method === 'np_postomat' ? 'Поштомат *' : 'Відділення *'}
          placeholder={data.city ? 'Введіть номер або адресу' : 'Спочатку оберіть місто'}
          disabled={!data.city}
          minChars={0}
          value={data.warehouse ? { ref: data.warehouse.ref, label: data.warehouse.name } : null}
          onSelect={(option) =>
            onChange({
              ...data,
              warehouse: option
                ? { ref: option.ref, number: '', name: option.label, shortAddress: option.sublabel }
                : null,
            })
          }
          fetchOptions={warehouses}
        />
      </div>
      <p className="mt-4 text-sm text-brand-muted">
        Доставку отримувач оплачує перевізнику окремо. Її вартість не входить у суму товарів.
      </p>
    </section>
  )
}
