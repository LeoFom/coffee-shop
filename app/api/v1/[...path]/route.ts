import { handleV1 } from '@/lib/contracts/v1/gateway'
import { nodejsFetch } from '@/lib/nodejs/fetcher'
import { getCheckoutMode, isCheckoutWrite } from '@/lib/checkout/mode'
import { randomUUID } from 'node:crypto'

export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ path: string[] }> }
async function handle(request: Request, context: Context) {
  const { path } = await context.params
  if (isCheckoutWrite(request.method, path) && getCheckoutMode() === 'disabled') {
    return Response.json(
      {
        error: {
          code: 'CHECKOUT_NOT_READY',
          message: 'Checkout is temporarily unavailable',
          fieldErrors: {},
          requestId: randomUUID(),
        },
      },
      { status: 503, headers: { 'cache-control': 'no-store' } },
    )
  }
  return handleV1(request, path, nodejsFetch)
}

export const GET = handle
export const POST = handle
export const PATCH = handle
export const DELETE = handle
