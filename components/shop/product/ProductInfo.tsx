import { ProductsType } from '@/types/products.types'

export default function ProductInfo({ product }: { product: ProductsType }) {
  const money = (amount: number) =>
    new Intl.NumberFormat('uk-UA', {
      style: 'currency',
      currency: product.currency ?? 'USD',
    }).format(amount)

  return (
    <div className="mb-6">
      <p className="text-sm text-brand-muted mb-2">
        {product.category}{' '}
        {product?.coffeeDetails?.roast && `• ${product?.coffeeDetails?.roast} Roast`}
      </p>

      <h1 className="font-serif text-4xl text-brand-brown mb-4">{product.name}</h1>

      <div className="flex items-end gap-3 mb-6">
        <span className="text-3xl font-bold text-brand-brown">{money(Number(product.price))}</span>
      </div>

      {product.description.trim() ? (
        <p className="text-brand-muted leading-relaxed">{product.description}</p>
      ) : null}
    </div>
  )
}
