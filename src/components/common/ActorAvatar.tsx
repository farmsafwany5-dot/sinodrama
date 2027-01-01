import { useState } from 'react'

interface ActorAvatarProps {
  src?: string | null
  name: string
  className?: string
  textClassName?: string
}

/**
 * Reusable actor avatar with lazy loading, object-cover framing, no-referrer policy
 * (for TMDB / external CDNs), and a clean initial-letter fallback when empty or failed.
 */
export function ActorAvatar({
  src,
  name,
  className = 'h-12 w-12',
  textClassName = 'text-base',
}: ActorAvatarProps) {
  const cleanSrc = (src || '').trim()
  const isSafeUrl = Boolean(cleanSrc) && !cleanSrc.toLowerCase().startsWith('data:')
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showImage = isSafeUrl && failedSrc !== cleanSrc
  const initial = (name || '?').trim().slice(0, 1).toUpperCase() || '?'

  if (showImage) {
    return (
      <img
        src={cleanSrc}
        alt={name}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(cleanSrc)}
        className={`shrink-0 rounded-full bg-[#1d1d28] object-cover object-top ${className}`}
      />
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
