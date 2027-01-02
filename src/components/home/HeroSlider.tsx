import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Heart, Info, Play, Star } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { STATUS_LABELS } from '../../types'
import { getDisplayTitle } from '../../utils/dramaMeta'
import { formatRatingTen } from '../../utils/rating'
import type { Drama } from '../../types'
import { SmartImage } from '../common/SmartImage'

interface HeroSliderProps {
  dramas: Drama[]
}

export function HeroSlider({ dramas }: HeroSliderProps) {
  const { openDrama, getUserState, toggleLike } = useApp()
  const [index, setIndex] = useState(0)

  const count = dramas.length
  const safeIndex = count > 0 ? index % count : 0
  const current = dramas[safeIndex]

  useEffect(() => {
    if (count <= 1) return
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % count)
    }, 6500)
    return () => window.clearInterval(timer)
  }, [count])

  if (!current) return null
  const userState = getUserState(current.id)
  const displayTitle = getDisplayTitle(current)

  return (
    <section className="relative h-[74vh] min-h-[500px] max-h-[760px] w-full overflow-hidden bg-[#0b0b0f]">
      <AnimatePresence mode="wait">
        <motion.div
          key={current.id}
          initial={{ opacity: 0.2, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0.2 }}
          transition={{ duration: 0.65, ease: 'easeOut' }}
          className="absolute inset-0"
        >
          <SmartImage
            src={current.backdrop || current.poster}
            alt={displayTitle}
            fallbackTitle={displayTitle}
            priority
            aspectClass="h-full w-full"
            className="h-full w-full object-cover object-[center_20%]"
          />
          {/* Cinematic dark scrims for crystal-clear RTL Arabic text contrast */}
          <div className="absolute inset-0 bg-gradient-to-l from-[#0b0b0f] via-[#0b0b0f]/75 to-[#0b0b0f]/20" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0f] via-[#0b0b0f]/30 to-[#0b0b0f]/55" />
        </motion.div>
      </AnimatePresence>

      {/* Hero content */}
      <div className="relative z-10 mx-auto flex h-full max-w-[1440px] flex-col justify-end px-4 pb-14 sm:px-6 md:justify-center md:pb-10 lg:px-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.4 }}
            className="max-w-2xl text-right"
          >
            {/* Meta line */}
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="rounded-md bg-[#e50914] px-2.5 py-1 text-white">
                {STATUS_LABELS[current.status]}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-[#f5b301]/15 px-2.5 py-1 text-[#f5b301] backdrop-blur-md">
                <Star className="h-3.5 w-3.5 fill-[#f5b301]" />
                {formatRatingTen(current.rating)}/10
              </span>
              <span className="rounded-md bg-white/10 px-2.5 py-1 text-white/90 backdrop-blur-md">
                {current.year}
              </span>
              <span className="rounded-md bg-white/10 px-2.5 py-1 text-white/90 backdrop-blur-md">
                {current.totalEpisodes} حلقة
              </span>
              <span className="rounded-md bg-white/10 px-2.5 py-1 text-white/90 backdrop-blur-md">
                {current.platform}
              </span>
            </div>

            <h1 className="text-3xl font-black leading-tight text-white drop-shadow sm:text-5xl">
              {displayTitle}
            </h1>
            <p className="mt-1 text-sm font-semibold text-white/70 sm:text-base">
              {current.titleEn && current.titleEn !== displayTitle ? current.titleEn : ''}
              {current.originalTitle && current.originalTitle !== displayTitle
                ? `${current.titleEn && current.titleEn !== displayTitle ? ' · ' : ''}${current.originalTitle}`
                : ''}
            </p>

            {/* Genre tags */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {current.genres.map((g) => (
                <span
                  key={g}
                  className="rounded-full border border-white/15 bg-black/35 px-3 py-0.5 text-[11px] font-semibold text-white/85 backdrop-blur-sm"
                >
                  {g}
                </span>
              ))}
            </div>

            <p className="mt-4 line-clamp-3 max-w-xl text-sm leading-relaxed text-[#d4d4e0] sm:text-base">
              {current.synopsis}
            </p>

            {/* CTA Buttons */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  openDrama(current.id, {
                    episodeId: current.episodes[0]?.id,
                    autoPlay: true,
                  })
                }
                className="inline-flex items-center gap-2 rounded-full bg-[#e50914] px-6 py-3 text-sm font-extrabold text-white shadow-xl shadow-[#e50914]/35 transition hover:scale-[1.03] hover:bg-[#ff1f2b] active:scale-[0.98]"
              >
                <Play className="h-4 w-4 fill-white" />
                <span>شاهد الآن</span>
              </button>
              <button
                type="button"
                onClick={() => openDrama(current.id)}
                className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-3 text-sm font-bold text-white backdrop-blur-md transition hover:bg-white/20"
              >
                <Info className="h-4 w-4" />
                <span>التفاصيل</span>
              </button>
              <button
                type="button"
                onClick={() => toggleLike(current.id)}
                aria-label={userState.liked ? 'إزالة من المفضلة' : 'أضف للمفضلة'}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-3 text-sm font-bold backdrop-blur-md transition ${
                  userState.liked
                    ? 'border-[#e50914]/50 bg-[#e50914]/20 text-white'
                    : 'border-white/20 bg-black/40 text-white/90 hover:bg-white/15'
                }`}
              >
                <Heart
                  className={`h-4 w-4 ${userState.liked ? 'fill-[#e50914] text-[#e50914]' : ''}`}
                />
                <span className="hidden sm:inline">
                  {userState.liked ? 'في المفضلة' : 'أضف للمفضلة'}
                </span>
              </button>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Slide navigation dots & arrows */}
        {count > 1 && (
          <div className="mt-8 flex items-center justify-between md:absolute md:bottom-8 md:left-10 md:right-10 md:mt-0">
            <div className="flex items-center gap-2">
              {dramas.map((d, i) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`الانتقال إلى ${getDisplayTitle(d)}`}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    i === safeIndex ? 'w-8 bg-[#e50914]' : 'w-2.5 bg-white/30 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
            <div className="hidden items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => setIndex((prev) => (prev - 1 + count) % count)}
                aria-label="المسلسل السابق"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md transition hover:bg-[#e50914]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIndex((prev) => (prev + 1) % count)}
                aria-label="المسلسل التالي"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md transition hover:bg-[#e50914]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
