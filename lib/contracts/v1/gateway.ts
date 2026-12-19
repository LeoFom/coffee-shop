import { randomUUID } from 'node:crypto'
import { ZodError } from 'zod'
import { z } from 'zod'
import {
  apiError,
  cartDTO,
  checkoutCreateInput,
  checkoutReceiptDTO,
  codReceiptsSummaryResponse,
  adminOrderListQuery,
  orderDetailResponse,
  orderIdParam,
  orderListQuery,
  orderListResponse,
  orderTransitionInput,
  orderTransitionResponse,
  adminProductQuery,
  productCreateInput,
  productIdParam,
  productPatchInput,
  productQuery,
  productResponse,
  productsResponse,
  productSlugParam,
  profilePatch,
  profileResponse,
  quoteDTO,
  quoteRequest,
  deliveryCitiesResponse,
  deliveryWarehousesResponse,
  reservedCartWrite,
  stockAdjustmentInput,
  stockAdjustmentResponse,
} from './schema'

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE'
type Backend = (
  path: string,
  options: { method: Method; body?: object; headers?: Record<string, string> },
) => Promise<Response>

function error(
  status: number,
  code: string,
  message: string,
  fieldErrors: Record<string, string[]> = {},
  upstreamHeaders?: Headers,
) {
  const headers = new Headers({ 'cache-control': 'no-store' })
  if (upstreamHeaders) {
    for (const name of ['retry-after', 'x-request-id']) {
      const value = upstreamHeaders.get(name)
      if (value) headers.set(name, value)
    }
    for (const cookie of upstreamHeaders.getSetCookie()) headers.append('set-cookie', cookie)
  }
  return Response.json(
    {
      error: { code, message, fieldErrors, requestId: headers.get('x-request-id') ?? randomUUID() },
    },
    { status, headers },
  )
}

export async function handleV1(
  request: Request,
  segments: string[],
  backend: Backend,
): Promise<Response> {
  const url = new URL(request.url)
  if (request.method !== 'GET' && request.headers.get('origin') !== url.origin)
    return error(403, 'FORBIDDEN', 'Invalid request origin')
  if (
    segments.some(
      (segment) =>
        !segment ||
        segment === '.' ||
        segment === '..' ||
        segment.includes('/') ||
        segment.includes('\\'),
    )
  )
    return error(404, 'NOT_FOUND', 'Route not found')

  let path: string
  let body: object | undefined
  let forwardedHeaders: Record<string, string> | undefined
  let responseSchema:
    | typeof productsResponse
    | typeof productResponse
    | typeof profileResponse
    | typeof stockAdjustmentResponse
    | typeof cartDTO
    | typeof quoteDTO
    | typeof checkoutReceiptDTO
    | typeof orderListResponse
    | typeof orderDetailResponse
    | typeof orderTransitionResponse
    | typeof codReceiptsSummaryResponse
    | typeof deliveryCitiesResponse
    | typeof deliveryWarehousesResponse
    | undefined
  try {
    const method = request.method as Method
    if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(method))
      return error(405, 'METHOD_NOT_ALLOWED', 'Method not allowed')
    if (method === 'GET' && segments.length === 2 && segments[0] === 'delivery') {
      const params = Object.fromEntries(url.searchParams)
      if ([...url.searchParams.keys()].length !== Object.keys(params).length)
        return error(400, 'VALIDATION_FAILED', 'Duplicate query field')
      if (segments[1] === 'cities') {
        const { query } = z.strictObject({ query: z.string().trim().min(2).max(100) }).parse(params)
        path = `/v1/delivery/cities?${new URLSearchParams({ query })}`
        responseSchema = deliveryCitiesResponse
      } else if (segments[1] === 'warehouses') {
        const query = z
          .strictObject({
            cityRef: z.string().trim().min(1).max(100),
            method: z.enum(['np_warehouse', 'np_postomat']),
            query: z.string().trim().max(100).optional(),
          })
          .parse(params)
        path = `/v1/delivery/warehouses?${new URLSearchParams(query)}`
        responseSchema = deliveryWarehousesResponse
      } else return error(404, 'NOT_FOUND', 'Route not found')
    } else if (method === 'GET' && segments.length === 1 && segments[0] === 'products') {
      const params = Object.fromEntries(url.searchParams)
      if ([...url.searchParams.keys()].length !== Object.keys(params).length)
        return error(400, 'VALIDATION_FAILED', 'Duplicate query field')
      const query = productQuery.parse(params)
      path = `/v1/products?${new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]))}`
      responseSchema = productsResponse
    } else if (
      method === 'GET' &&
      segments.length === 2 &&
      segments[0] === 'admin' &&
      segments[1] === 'products'
    ) {
      const params = Object.fromEntries(url.searchParams)
      if ([...url.searchParams.keys()].length !== Object.keys(params).length)
        return error(400, 'VALIDATION_FAILED', 'Duplicate query field')
      const query = adminProductQuery.parse(params)
      path = `/v1/admin/products?${new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]))}`
      responseSchema = productsResponse
    } else if (method === 'GET' && segments.length === 2 && segments[0] === 'products') {
      const { id } = productIdParam.parse({ id: segments[1] })
      if (url.search) return error(400, 'VALIDATION_FAILED', 'Unknown query field')
      path = `/v1/products/${id}`
      responseSchema = productResponse
    } else if (
      method === 'GET' &&
      segments.length === 3 &&
      segments[0] === 'admin' &&
      segments[1] === 'cod-receipts' &&
      segments[2] === 'summary'
    ) {
      if (url.search) return error(400, 'VALIDATION_FAILED', 'Unknown query field')
      path = '/v1/admin/cod-receipts/summary'
      responseSchema = codReceiptsSummaryResponse
    } else if (
      method === 'GET' &&
      ((segments.length === 1 && segments[0] === 'orders') ||
        (segments.length === 2 && segments[0] === 'admin' && segments[1] === 'orders'))
    ) {
      const params = Object.fromEntries(url.searchParams)
      if ([...url.searchParams.keys()].length !== Object.keys(params).length)
        return error(400, 'VALIDATION_FAILED', 'Duplicate query field')
      const isAdmin = segments[0] === 'admin'
      const query = isAdmin ? adminOrderListQuery.parse(params) : orderListQuery.parse(params)
      const queryString = new URLSearchParams(
        Object.entries(query).map(([key, value]) => [key, String(value)]),
      )
      path = `${isAdmin ? '/v1/admin/orders' : '/v1/orders'}?${queryString}`
      responseSchema = orderListResponse
    } else if (
      method === 'GET' &&
      ((segments.length === 2 && segments[0] === 'orders') ||
        (segments.length === 3 && segments[0] === 'admin' && segments[1] === 'orders'))
    ) {
      if (url.search) return error(400, 'VALIDATION_FAILED', 'Unknown query field')
      const isAdmin = segments[0] === 'admin'
      const { id } = orderIdParam.parse({ id: segments[isAdmin ? 2 : 1] })
      path = `${isAdmin ? '/v1/admin/orders' : '/v1/orders'}/${id}`
      responseSchema = orderDetailResponse
    } else if (
      method === 'POST' &&
      segments.length === 4 &&
      segments[0] === 'admin' &&
      segments[1] === 'orders' &&
      segments[3] === 'actions'
    ) {
      if (url.search) return error(400, 'VALIDATION_FAILED', 'Unknown query field')
      const { id } = orderIdParam.parse({ id: segments[2] })
      path = `/v1/admin/orders/${id}/actions`
      body = orderTransitionInput.parse(await request.json())
      responseSchema = orderTransitionResponse
    } else if (
      method === 'GET' &&
      segments.length === 3 &&
      segments[0] === 'products' &&
      segments[1] === 'slug'
    ) {
      const { slug } = productSlugParam.parse({ slug: segments[2] })
      if (url.search) return error(400, 'VALIDATION_FAILED', 'Unknown query field')
      path = `/v1/products/slug/${encodeURIComponent(slug)}`
      responseSchema = productResponse
    } else if (
      segments.length === 2 &&
      segments[0] === 'profile' &&
      segments[1] === 'me' &&
      (method === 'GET' || method === 'PATCH')
    ) {
      if (url.search) return error(400, 'VALIDATION_FAILED', 'Unknown query field')
      path = '/v1/profile/me'
      responseSchema = profileResponse
      if (method === 'PATCH') body = profilePatch.parse(await request.json())
    } else if (method === 'GET' && segments.length === 1 && segments[0] === 'cart') {
      if (url.search) return error(400, 'VALIDATION_FAILED', 'Unknown query field')
      path = '/v1/cart'
      responseSchema = cartDTO
    } else if (
      method === 'POST' &&
      segments.length === 2 &&
      segments[0] === 'cart' &&
      segments[1] === 'items'
    ) {
      if (url.search) return error(400, 'VALIDATION_FAILED', 'Unknown query field')
      path = '/v1/cart/items'
      body = reservedCartWrite.parse(await request.json())
      responseSchema = cartDTO
    } else if (
      method === 'PATCH' &&
      segments.length === 3 &&
      segments[0] === 'cart' &&
      segments[1] === 'items'
    ) {
      const { id } = productIdParam.parse({ id: segments[2] })
      if (url.search) return error(400, 'VALIDATION_FAILED', 'Unknown query field')
      path = `/v1/cart/items/${id}`
      body = z
        .strictObject({
          quantity: z.number().int().positive(),
          expectedRevision: z.number().int().nonnegative(),
        })
        .parse(await request.json())
      responseSchema = cartDTO
    } else if (
      method === 'DELETE' &&
      segments.length === 3 &&
      segments[0] === 'cart' &&
      segments[1] === 'items'
    ) {
      const { id } = productIdParam.parse({ id: segments[2] })
      const params = Object.fromEntries(url.searchParams)
      if ([...url.searchParams.keys()].length !== Object.keys(params).length)
        return error(400, 'VALIDATION_FAILED', 'Duplicate query field')
      const { expectedRevision } = z
        .strictObject({ expectedRevision: z.coerce.number().int().nonnegative() })
        .parse(params)
      path = `/v1/cart/items/${id}?expectedRevision=${expectedRevision}`
      responseSchema = cartDTO
    } else if (method === 'POST' && segments.length === 1 && segments[0] === 'orders') {
      if (url.search) return error(400, 'VALIDATION_FAILED', 'Unknown query field')
      path = '/v1/orders'
      const key = z.uuid().parse(request.headers.get('idempotency-key'))
      forwardedHeaders = { 'idempotency-key': key }
      body = checkoutCreateInput.parse(await request.json())
      responseSchema = checkoutReceiptDTO
    } else if (
      method === 'GET' &&
      segments.length === 3 &&
      segments[0] === 'checkout' &&
      segments[1] === 'requests'
    ) {
      if (url.search) return error(400, 'VALIDATION_FAILED', 'Unknown query field')
      const key = z.uuid().parse(segments[2])
      path = `/v1/checkout/requests/${key}`
      responseSchema = checkoutReceiptDTO
    } else if (
      method === 'POST' &&
      segments.length === 2 &&
      segments[0] === 'checkout' &&
      segments[1] === 'quotes'
    ) {
      if (url.search) return error(400, 'VALIDATION_FAILED', 'Unknown query field')
      path = '/v1/checkout/quotes'
      body = quoteRequest.parse(await request.json())
      responseSchema = quoteDTO
    } else if (
      method === 'POST' &&
      segments.length === 2 &&
      segments[0] === 'admin' &&
      segments[1] === 'products'
    ) {
      if (url.search) return error(400, 'VALIDATION_FAILED', 'Unknown query field')
      path = '/v1/admin/products'
      body = productCreateInput.parse(await request.json())
      responseSchema = productResponse
    } else if (
      method === 'POST' &&
      segments.length === 4 &&
      segments[0] === 'admin' &&
      segments[1] === 'products' &&
      segments[3] === 'stock-adjustments'
    ) {
      const { id } = productIdParam.parse({ id: segments[2] })
      if (url.search) return error(400, 'VALIDATION_FAILED', 'Unknown query field')
      path = `/v1/admin/products/${id}/stock-adjustments`
      body = stockAdjustmentInput.parse(await request.json())
      responseSchema = stockAdjustmentResponse
    } else if (
      method === 'PATCH' &&
      segments.length === 3 &&
      segments[0] === 'admin' &&
      segments[1] === 'products'
    ) {
      const { id } = productIdParam.parse({ id: segments[2] })
      if (url.search) return error(400, 'VALIDATION_FAILED', 'Unknown query field')
      path = `/v1/admin/products/${id}`
      body = productPatchInput.parse(await request.json())
      responseSchema = productResponse
    } else return error(404, 'NOT_FOUND', 'Route not found')
  } catch (cause) {
    if (cause instanceof ZodError) {
      const fieldErrors: Record<string, string[]> = {}
      for (const issue of cause.issues) {
        const key = issue.path.map(String).join('.') || '_root'
        ;(fieldErrors[key] ??= []).push(issue.message)
      }
      return error(400, 'VALIDATION_FAILED', 'Validation failed', fieldErrors)
    }
    return error(400, 'VALIDATION_FAILED', 'Invalid JSON body')
  }

  let upstream: Response
  try {
    upstream = await backend(path, {
      method: request.method as Method,
      ...(body === undefined ? {} : { body }),
      ...(forwardedHeaders === undefined ? {} : { headers: forwardedHeaders }),
    })
  } catch {
    return error(503, 'API_UNAVAILABLE', 'API is temporarily unavailable')
  }

  const headers = new Headers({
    'cache-control': 'no-store',
    'content-type': 'application/json',
    'x-content-type-options': 'nosniff',
  })
  for (const cookie of upstream.headers.getSetCookie()) headers.append('set-cookie', cookie)
  const requestId = upstream.headers.get('x-request-id')
  if (requestId) headers.set('x-request-id', requestId)
  for (const name of ['retry-after', 'idempotency-replayed']) {
    const value = upstream.headers.get(name)
    if (value) headers.set(name, value)
  }
  let payload: unknown
  try {
    payload = await upstream.json()
  } catch {
    return upstream.status === 503
      ? error(503, 'API_UNAVAILABLE', 'API is temporarily unavailable', {}, headers)
      : error(502, 'BAD_GATEWAY', 'Invalid API response', {}, headers)
  }
  if (upstream.ok && responseSchema) {
    const parsed = responseSchema.safeParse(payload)
    if (!parsed.success) return error(502, 'BAD_GATEWAY', 'Invalid API response', {}, headers)
    return Response.json(parsed.data, { status: upstream.status, headers })
  }
  if (!upstream.ok) {
    const parsed = apiError.safeParse(payload)
    if (!parsed.success)
      return error(
        upstream.status === 503 ? 503 : 502,
        upstream.status === 503 ? 'API_UNAVAILABLE' : 'BAD_GATEWAY',
        upstream.status === 503 ? 'API is temporarily unavailable' : 'Invalid API error',
        {},
        headers,
      )
    return Response.json(parsed.data, { status: upstream.status, headers })
  }
  return error(502, 'BAD_GATEWAY', 'Unexpected API response')
}
