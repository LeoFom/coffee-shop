import ProductActions from './ProductActions'
import ProductInfo from './ProductInfo'
import ProductPhoto from '@/components/shop/ProductPhoto'
import MyContainer from '@/ui/MyContainer'
import type { ProductsType } from '@/types/products.types'

interface Props {
  product: ProductsType
}

export default function ProductDetails({ product }: Props) {
  return (
    <div className="bg-brand-bg min-h-screen px-6 pt-20 pb-10">
      <MyContainer className="flex items-center justify-between gap-20">
        <div className="relative bg-card-sand rounded-3xl h-[450px] w-[500px] flex items-center justify-center">
          <ProductPhoto
            key={product.imageUrl}
            src={product.imageUrl}
            alt={product.name}
            sizes="(max-width: 768px) 100vw, 500px"
          />

          {product.discount && (
            <div className="absolute top-4 left-4 bg-brand-brown text-white text-xs px-3 py-1 rounded-full font-bold">
              Member Perk
            </div>
          )}
        </div>

        <div className="flex flex-col">
          <ProductInfo product={product} />
          <ProductActions product={product} />
        </div>
      </MyContainer>
    </div>
  )
}
