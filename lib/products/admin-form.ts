import {
  productCreateInput,
  productPatchInput,
  type ProductCreateInput,
  type ProductDTO,
  type ProductPatchInput,
} from '../contracts/v1/schema'

export type ProductFormValues = {
  name: string
  sku: string
  description: string
  imageUrl: string
  category: ProductDTO['category']
  price: string
  initialStockQuantity: string
  isActive: boolean
  coffeeType: string
  roast: string
  originCountry: string
  region: string
  farm: string
  processingStation: string
  variety: string
  processingMethod: string
  altitudeMin: string
  altitudeMax: string
  scaScore: string
  arabicaPercent: string
  robustaPercent: string
  weightGrams: string
  roastDate: string
  flavorNotes: string
  brewingMethods: string
}

export function emptyProductForm(): ProductFormValues {
  return {
    name: '',
    sku: '',
    description: '',
    imageUrl: '',
    category: 'Coffee',
    price: '',
    initialStockQuantity: '0',
    isActive: true,
    coffeeType: 'Beans',
    roast: '',
    originCountry: '',
    region: '',
    farm: '',
    processingStation: '',
    variety: '',
    processingMethod: '',
    altitudeMin: '',
    altitudeMax: '',
    scaScore: '',
    arabicaPercent: '',
    robustaPercent: '',
    weightGrams: '',
    roastDate: '',
    flavorNotes: '',
    brewingMethods: '',
  }
}

export function productFormFromDTO(product: ProductDTO): ProductFormValues {
  const coffee = product.coffeeDetails
  return {
    name: product.name,
    sku: product.sku ?? '',
    description: product.description ?? '',
    imageUrl: product.imageUrl ?? '',
    category: product.category,
    price: product.currency === 'UAH' ? (product.priceMinor / 100).toFixed(2) : '',
    initialStockQuantity: String(product.stockQuantity),
    isActive: product.isActive,
    coffeeType: coffee?.coffeeType ?? 'Beans',
    roast: coffee?.roast ?? '',
    originCountry: coffee?.originCountry ?? '',
    region: coffee?.region ?? '',
    farm: coffee?.farm ?? '',
    processingStation: coffee?.processingStation ?? '',
    variety: coffee?.variety ?? '',
    processingMethod: coffee?.processingMethod ?? '',
    altitudeMin: coffee?.altitudeMin?.toString() ?? '',
    altitudeMax: coffee?.altitudeMax?.toString() ?? '',
    scaScore: coffee?.scaScore ?? '',
    arabicaPercent: coffee?.arabicaPercent?.toString() ?? '',
    robustaPercent: coffee?.robustaPercent?.toString() ?? '',
    weightGrams: coffee?.weightGrams?.toString() ?? '',
    roastDate: coffee?.roastDate?.slice(0, 10) ?? '',
    flavorNotes: coffee?.flavorNotes.join(', ') ?? '',
    brewingMethods: coffee?.brewingMethods.join(', ') ?? '',
  }
}

export function moneyToMinor(value: string): number {
  const normalized = value.trim().replace(',', '.')
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized))
    throw new Error('Enter a UAH price with up to two decimal places')
  const [whole, fraction = ''] = normalized.split('.')
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (!Number.isSafeInteger(minor) || minor > 9_999_999_999)
    throw new Error('Price exceeds the allowed range')
  return minor
}

const textOrNull = (value: string) => value.trim() || null
const intOrNull = (value: string) => (value.trim() === '' ? null : Number(value))
const list = (value: string) =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)

function coffeeData(value: ProductFormValues) {
  return {
    coffeeType: value.coffeeType,
    roast: textOrNull(value.roast),
    originCountry: textOrNull(value.originCountry),
    region: textOrNull(value.region),
    farm: textOrNull(value.farm),
    processingStation: textOrNull(value.processingStation),
    variety: textOrNull(value.variety),
    processingMethod: textOrNull(value.processingMethod),
    altitudeMin: intOrNull(value.altitudeMin),
    altitudeMax: intOrNull(value.altitudeMax),
    scaScore: textOrNull(value.scaScore),
    arabicaPercent: intOrNull(value.arabicaPercent),
    robustaPercent: intOrNull(value.robustaPercent),
    weightGrams: intOrNull(value.weightGrams),
    roastDate: value.roastDate ? new Date(`${value.roastDate}T00:00:00.000Z`).toISOString() : null,
    flavorNotes: list(value.flavorNotes),
    brewingMethods: list(value.brewingMethods),
  }
}

function commonFields(value: ProductFormValues, includePrice = true) {
  return {
    name: value.name.trim(),
    sku: textOrNull(value.sku),
    description: textOrNull(value.description),
    imageUrl: textOrNull(value.imageUrl),
    category: value.category,
    ...(includePrice ? { priceMinor: moneyToMinor(value.price), currency: 'UAH' } : {}),
    isActive: value.isActive,
  }
}

export function formToCreate(value: ProductFormValues): ProductCreateInput {
  return productCreateInput.parse({
    ...commonFields(value),
    initialStockQuantity: Number(value.initialStockQuantity),
    coffeeDetails: value.category === 'Coffee' ? coffeeData(value) : null,
  })
}

export function formToPatch(value: ProductFormValues, original: ProductDTO): ProductPatchInput {
  return productPatchInput.parse({
    ...commonFields(value, original.currency === 'UAH' || value.price.trim() !== ''),
    expectedRevision: original.revision,
    ...(value.category === 'Coffee'
      ? { coffeeDetails: coffeeData(value) }
      : original.coffeeDetails
        ? { coffeeDetails: null }
        : {}),
  })
}
