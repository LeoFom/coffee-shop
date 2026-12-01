import Link from 'next/link'

export default function ProductNotFound() {
  return (
    <main className="mx-auto max-w-3xl px-6 pb-24 pt-40">
      <h1 className="font-serif text-3xl text-brand-brown">Product not found</h1>
      <p className="mt-4 text-brand-muted">This product is no longer available in the shop.</p>
      <Link href="/shop" className="mt-6 inline-block text-brand-brown underline">
        Back to shop
      </Link>
    </main>
  )
}
