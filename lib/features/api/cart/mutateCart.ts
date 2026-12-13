'use client'

import { fetchWithAuth } from '@/lib/auth/fetchWithAuth'
import { cartDTO } from '@/lib/contracts/v1/schema'
import { CartSnapshotError, getCartSnapshot, toCartSnapshot } from './getCartItems'
import { setCartSnapshot } from '@/store/cart/cartSlice'
import { store } from '@/store/store'

export type CartMutationResult = 'ok' | 'unauthenticated' | 'conflict' | 'error'
let pending: Promise<unknown> = Promise.resolve()

function serial<T>(task: () => Promise<T>): Promise<T> {
  const result = pending.then(task, task)
  pending = result.catch(() => undefined)
  return result
}

async function mutate(
  path: (revision: number) => string,
  method: 'POST' | 'PATCH' | 'DELETE',
  data?: Record<string, unknown>,
): Promise<CartMutationResult> {
  return serial(async () => {
    const generation = store.getState().cart.generation
    let revision = store.getState().cart.revision
    if (revision === null) {
      try {
        const snapshot = await getCartSnapshot()
        if (store.getState().cart.generation !== generation) return 'error'
        store.dispatch(setCartSnapshot(snapshot))
        revision = snapshot.revision
      } catch (error) {
        return error instanceof CartSnapshotError && error.status === 401
          ? 'unauthenticated'
          : 'error'
      }
    }
    const response = await fetchWithAuth(path(revision), {
      method,
      ...(method === 'DELETE'
        ? {}
        : {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...data, expectedRevision: revision }),
          }),
    })
    if (response.status === 401) return 'unauthenticated'
    if (store.getState().cart.generation !== generation) return 'error'
    if (response.ok) {
      try {
        store.dispatch(setCartSnapshot(toCartSnapshot(cartDTO.parse(await response.json()))))
        return 'ok'
      } catch {
        return 'error'
      }
    }
    if (response.status === 409 || response.status === 503) {
      try {
        const latest = await getCartSnapshot()
        if (store.getState().cart.generation === generation) store.dispatch(setCartSnapshot(latest))
      } catch {
        // Keep the last visible state; the next explicit action will re-read it.
      }
      return response.status === 409 ? 'conflict' : 'error'
    }
    return 'error'
  })
}

export function addCartItem(productId: string, quantity: number) {
  return mutate(() => '/api/v1/cart/items', 'POST', { productId, quantity })
}

export function setCartItemQuantity(itemId: string, quantity: number) {
  return mutate(() => `/api/v1/cart/items/${itemId}`, 'PATCH', { quantity })
}

export function removeCartItem(itemId: string) {
  return mutate((revision) => `/api/v1/cart/items/${itemId}?expectedRevision=${revision}`, 'DELETE')
}
