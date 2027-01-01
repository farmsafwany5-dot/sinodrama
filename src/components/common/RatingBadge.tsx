import { Star } from 'lucide-react'
import { formatRatingTen } from '../../utils/rating'

interface RatingBadgeProps {
  rating: number
  scale?: '100' | '10'
  className?: string
}

export function RatingBadge({ rating, scale = '10', className = '' }: RatingBadgeProps) {
  const label =
    scale === '10'
      ? formatRatingTen(rating)
      : `${Math.round(rating <= 10 ? rating * 10 : rating)}`
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-xs font-bold text-[#f5b301] backdrop-blur-md ${className}`}
    >
      <Star className="h-3 w-3 fill-[#f5b301] text-[#f5b301]" />
      <span className="tabular-nums">{label}</span>
    </span>
  )
}
