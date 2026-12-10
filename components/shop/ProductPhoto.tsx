'use client'

import { useState } from 'react'
import Image from 'next/image'

export default function ProductPhoto({
  src,
  alt,
  sizes,
}: {
  src?: string | null
  alt: string
  sizes: string
}) {
  const [failed, setFailed] = useState(false)
  if (!src || failed)
    return <span className="text-center text-sm text-brand-muted">Photo coming soon</span>
  return (
    <Image
      src={src}
      alt={alt}
      sizes={sizes}
      fill
      unoptimized
      className="object-cover"
      onError={() => setFailed(true)}
    />
  )
}
