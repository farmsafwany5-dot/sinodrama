import { useLayoutEffect, useRef, useState } from 'react'

interface SmartImageProps {
  src: string
  alt: string
  className?: string
  aspectClass?: string
  fallbackTitle?: string
  priority?: boolean
}

// Module-level cache of already-loaded image URLs so tab switches render instantly without opacity-0 flashes
const loadedImageUrls = new Set<string>()

function buildFallbackSvg(title: string): string {
  const safeTitle = (title || 'سينو دراما').slice(0, 24).replace(/[<>&"']/g, '')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#191926"/>
        <stop offset="55%" stop-color="#12121a"/>
        <stop offset="100%" stop-color="#271217"/>
      </linearGradient>
    </defs>
    <rect width="400" height="600" fill="url(#g)"/>
    <circle cx="200" cy="240" r="70" fill="#e50914" fill-opacity="0.16" stroke="#e50914" stroke-opacity="0.4" stroke-width="2"/>
    <path d="M185 212L232 240L185 268Z" fill="#f5b301" fill-opacity="0.9"/>
    <text x="200" y="365" fill="#f5f5f7" font-family="Cairo, sans-serif" font-size="24" font-weight="700" text-anchor="middle">${safeTitle}</text>
    <text x="200" y="398" fill="#a3a3b5" font-family="Cairo, sans-serif" font-size="14" text-anchor="middle">سينو دراما</text>
  </svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export function SmartImage({
  src,
  alt,
  className = '',
  aspectClass = '',
  fallbackTitle,
  priority = false,
}: SmartImageProps) {
  const imgRef = useRef<HTMLImageElement>(null)
  const cleanSrc = (src || '').trim()
  const [erroredSrc, setErroredSrc] = useState<string | null>(null)
  const [loadedSrc, setLoadedSrc] = useState<string | null>(() =>
    cleanSrc && loadedImageUrls.has(cleanSrc) ? cleanSrc : null,
  )

  const errored = !cleanSrc || erroredSrc === cleanSrc
  const isLoaded = errored || loadedImageUrls.has(cleanSrc) || loadedSrc === cleanSrc
  const resolvedSrc = errored ? buildFallbackSvg(fallbackTitle || alt) : cleanSrc

  useLayoutEffect(() => {
    if (!cleanSrc || errored) return
    const img = imgRef.current
    if (img && img.complete && img.naturalWidth > 0) {
      loadedImageUrls.add(cleanSrc)
      setLoadedSrc(cleanSrc)
    }
  }, [cleanSrc, errored])

  return (
    <div className={`relative overflow-hidden bg-[#1a1a24] ${aspectClass}`}>
      {!isLoaded && !priority && (
        <div
          className="absolute inset-0 bg-[#1a1a24] skeleton-shimmer"
          aria-hidden="true"
        />
      )}
      <img
        ref={imgRef}
        src={resolvedSrc}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        onLoad={() => {
          if (cleanSrc && !errored) {
            loadedImageUrls.add(cleanSrc)
            setLoadedSrc(cleanSrc)
          }
        }}
        onError={() => {
          setErroredSrc(cleanSrc)
        }}
        className={`h-full w-full object-cover transition-opacity duration-150 ${
          isLoaded || priority ? 'opacity-100' : 'opacity-0'
        } ${className}`}
      />
    </div>
  )
}
