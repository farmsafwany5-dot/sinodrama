import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Drama } from '../../types'
import { DramaCard } from './DramaCard'

interface DramaCarouselProps {
  title: string
  subtitle?: string
  dramas: Drama[]
  onViewAll?: () => void
  icon?: React.ReactNode
}

export function DramaCarousel({ title, subtitle, dramas, onViewAll, icon }: DramaCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [canScroll, setCanScroll] = useState(false)

  const checkOverflow = useCallback(() => {
    const el = scrollerRef.current
    if (!el) return
    setCanScroll(el.scrollWidth > el.clientWidth + 2)
  }, [])

  useEffect(() => {
    checkOverflow()
    const el = scrollerRef.current
    if (!el) return
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(checkOverflow) : null
    ro?.observe(el)
    window.addEventListener('resize', checkOverflow)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', checkOverflow)
    }
  }, [checkOverflow, dramas.length])

  if (dramas.length === 0) return null

  // In RTL, negative scrollLeft moves forward (left), positive moves back (right)
  const scrollByAmount = (direction: 'next' | 'prev') => {
    const el = scrollerRef.current
    if (!el) return
    const delta = Math.max(260, el.clientWidth * 0.72)
    el.scrollBy({
      left: direction === 'next' ? -delta : delta,
      behavior: 'smooth',
    })
  }

  return (
    <section className="relative py-5">
      <div className="mb-3.5 flex items-end justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <div className="flex items-center gap-2.5">
          {icon && <span className="text-[#e50914]">{icon}</span>}
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-white sm:text-xl">{title}</h2>
            {subtitle && <p className="text-xs text-[#a3a3b5]">{subtitle}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {canScroll && (
            <div className="hidden items-center gap-1.5 sm:flex">
              <button
                type="button"
                onClick={() => scrollByAmount('prev')}
                aria-label="التمرير لليمين"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#15151d] text-white/80 transition hover:bg-[#e50914] hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollByAmount('next')}
                aria-label="التمرير لليسار"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#15151d] text-white/80 transition hover:bg-[#e50914] hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
          )}
          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="flex items-center gap-1 rounded-full bg-white/5 px-3 py-1.5 text-xs font-bold text-[#a3a3b5] transition hover:bg-white/10 hover:text-white"
            >
              <span>عرض الكل</span>
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="no-scrollbar flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-2 sm:gap-4 sm:px-6 lg:px-10"
      >
        {dramas.map((drama) => (
          <div
            key={drama.id}
            className="w-[42vw] max-w-[205px] shrink-0 snap-start sm:w-[175px] md:w-[190px] lg:w-[200px]"
          >
            <DramaCard drama={drama} />
          </div>
        ))}
      </div>
    </section>
  )
}
