import ProductDetails from '@/components/shop/product/ProductDetails'
import { getProductsBySlug } from '@/lib/features/api/products/getProductsBySlug'
import { notFound } from 'next/navigation'

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const product = await getProductsBySlug(slug)
  if (!product) notFound()

  return (
    <div>
      <ProductDetails product={product} />
    </div>
  )
}
