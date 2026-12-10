import {
  apiError,
  productResponse,
  stockAdjustmentResponse,
  type ProductCreateInput,
  type ProductPatchInput,
  type StockAdjustmentInput,
} from '@/lib/contracts/v1/schema'

async function send(path: string, method: 'POST' | 'PATCH', body: object): Promise<unknown> {
  const response = await fetch(`/api/v1${path}`, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new Error('Invalid server response. Try again or check service status.')
  }
  if (!response.ok) {
    const parsed = apiError.safeParse(payload)
    if (!parsed.success) throw new Error(`Request failed (${response.status})`)
    const details = Object.values(parsed.data.error.fieldErrors).flat().join('; ')
    throw new Error(details || parsed.data.error.message)
  }
  return payload
}

export async function createAdminProduct(input: ProductCreateInput) {
  return productResponse.parse(await send('/admin/products', 'POST', input)).data
}

export async function patchAdminProduct(id: string, input: ProductPatchInput) {
  return productResponse.parse(await send(`/admin/products/${id}`, 'PATCH', input)).data
}

export async function adjustAdminStock(id: string, input: StockAdjustmentInput) {
  return stockAdjustmentResponse.parse(
    await send(`/admin/products/${id}/stock-adjustments`, 'POST', input),
  ).data
}
