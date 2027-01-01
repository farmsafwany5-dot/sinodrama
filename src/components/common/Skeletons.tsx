export function CardSkeleton() {
  return (
    <div className="w-full space-y-2.5">
      <div className="aspect-[2/3] w-full rounded-xl skeleton-shimmer" />
      <div className="h-4 w-4/5 rounded skeleton-shimmer" />
      <div className="h-3 w-1/2 rounded skeleton-shimmer" />
    </div>
  )
}

export function HeroSkeleton() {
  return (
    <div className="relative h-[68vh] min-h-[460px] w-full skeleton-shimmer">
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#0b0b0f] to-transparent" />
    </div>
  )
}
