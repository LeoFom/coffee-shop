import { z } from 'zod'

const pendingSchema = z.strictObject({
  version: z.literal(1),
  key: z.uuid(),
  quoteId: z.uuid(),
})

export type PendingCheckout = z.infer<typeof pendingSchema>
export type PendingRead =
  { kind: 'none' } | { kind: 'valid'; value: PendingCheckout } | { kind: 'invalid' }

export function pendingStorageKey(userId: string) {
  return `coffeo:checkout:v1:${z.uuid().parse(userId)}`
}

export function readPendingCheckout(storage: Storage, userId: string): PendingRead {
  const raw = storage.getItem(pendingStorageKey(userId))
  if (raw === null) return { kind: 'none' }
  try {
    return { kind: 'valid', value: pendingSchema.parse(JSON.parse(raw)) }
  } catch {
    return { kind: 'invalid' }
  }
}

export function savePendingCheckout(storage: Storage, userId: string, value: PendingCheckout) {
  storage.setItem(pendingStorageKey(userId), JSON.stringify(pendingSchema.parse(value)))
}

export function clearPendingCheckout(storage: Storage, userId: string) {
  storage.removeItem(pendingStorageKey(userId))
}
