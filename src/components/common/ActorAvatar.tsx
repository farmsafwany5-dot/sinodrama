import { useLayoutEffect, useRef, useState } from 'react'

interface ActorAvatarProps {
  src?: string | null
  name: string
  className?: string
  textClassName?: string
}

// Keep track of already-loaded avatar URLs so switching tabs never dims/flashes cached photos
const loadedAvatarUrls = new Set<string>()

/**
 * Reusable actor avatar with lazy loading, object-cover framing, no-referrer policy
 * (for TMDB / external CDNs), instant cached rendering (150ms fade), and a clean
 * initial-letter fallback when empty or failed.
 */
export function ActorAvatar({
  src,
  name,
  className = 'h-12 w-12',
  textClassName = 'text-base',
}: ActorAvatarProps) {
  const imgRef = useRef<HTMLImageElement>(null)
  const cleanSrc = (src || '').trim()
  const isSafeUrl = Boolean(cleanSrc) && !cleanSrc.toLowerCase().startsWith('data:')
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const [loadedSrc, setLoadedSrc] = useState<string | null>(() =>
    isSafeUrl && loadedAvatarUrls.has(cleanSrc) ? cleanSrc : null,
  )

  const showImage = isSafeUrl && failedSrc !== cleanSrc
  const isLoaded = showImage && (loadedAvatarUrls.has(cleanSrc) || loadedSrc === cleanSrc)
  const initial = (name || '?').trim().slice(0, 1).toUpperCase() || '?'

  useLayoutEffect(() => {
    if (!showImage) return
    const img = imgRef.current
    if (img && img.complete && img.naturalWidth > 0) {
      loadedAvatarUrls.add(cleanSrc)
      setLoadedSrc(cleanSrc)
    }
  }, [cleanSrc, showImage])

  if (showImage) {
    return (
      <div className={`relative shrink-0 overflow-hidden rounded-full bg-[#1d1d28] ${className}`}>
        {!isLoaded && (
          <div className="absolute inset-0 skeleton-shimmer opacity-70" aria-hidden="true" />
        )}
        <img
          ref={imgRef}
          src={cleanSrc}
          alt={name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => {
            loadedAvatarUrls.add(cleanSrc)
            setLoadedSrc(cleanSrc)
          }}
          onError={() => setFailedSrc(cleanSrc)}
          className={`h-full w-full object-cover object-top transition-opacity duration-150 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>
    )
  }

  return (
    <div
      aria-label={name}
      className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#e50914] to-[#60070e] font-black uppercase text-white ${className} ${textClassName}`}
    >
      {initial}
    </div>
  )
}
