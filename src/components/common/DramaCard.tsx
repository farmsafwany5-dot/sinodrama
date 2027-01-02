import { Heart, Play, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { STATUS_LABELS } from '../../types'
import type { Drama, WatchProgress } from '../../types'
import { RatingBadge } from './RatingBadge'
import { SmartImage } from './SmartImage'
import { getDisplaySubtitle, getDisplayTitle } from '../../utils/dramaMeta'

interface DramaCardProps {
  drama: Drama
  progress?: WatchProgress
  onRemoveProgress?: () => void
  compact?: boolean
}

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${m}:${rem.toString().padStart(2, '0')}`
}

export function DramaCard({ drama, progress, onRemoveProgress, compact = false }: DramaCardProps) {
  const { openDrama, getUserState, toggleLike } = useApp()
  const state = getUserState(drama.id)
  const displayTitle = getDisplayTitle(drama)

  const handleOpen = () => {
    if (progress) {
      openDrama(drama.id, { episodeId: progress.episodeId, autoPlay: true })
    } else {
      openDrama(drama.id)
    }
  }

  if (progress) {
    return (
      <article className="group relative flex w-full flex-col overflow-hidden rounded-2xl bg-[#15151d] transition duration-300 hover:-translate-y-1 hover:bg-[#1c1c28] hover:shadow-xl hover:shadow-black/50">
        <div
          onClick={handleOpen}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && handleOpen()}
          className="relative aspect-[16/10] w-full cursor-pointer overflow-hidden"
        >
          <SmartImage
            src={drama.backdrop || drama.poster}
            alt={displayTitle}
            fallbackTitle={displayTitle}
            className="h-full w-full object-cover object-top transition duration-500 group-hover:scale-105"
            aspectClass="h-full w-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0f]/95 via-[#0b0b0f]/25 to-transparent" />
          <div className="absolute inset-0 flex items-center justify-center opacity-0 transition duration-300 group-hover:opacity-100">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e50914] text-white shadow-lg shadow-[#e50914]/40 transition group-hover:scale-110">
              <Play className="h-5 w-5 fill-white mr-[-2px]" />
            </span>
          </div>
          {onRemoveProgress && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onRemoveProgress()
              }}
              aria-label="مسح من القائمة"
              className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/75 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-md transition hover:border-[#e50914] hover:bg-[#e50914]"
            >
              <X className="h-3 w-3" />
              <span>مسح من القائمة</span>
            </button>
          )}
          <span className="absolute right-2 top-2 rounded-full bg-[#e50914] px-2 py-0.5 text-[10px] font-black text-white shadow tabular-nums">
            {progress.percentage}%
          </span>
          <div className="absolute bottom-2 right-3 left-3 flex items-center justify-between text-[11px] font-semibold text-white/90">
            <span>الحلقة {progress.episodeNumber}</span>
            <span className="tabular-nums text-[#f5b301]">
              {formatSeconds(progress.currentTime)} / {formatSeconds(progress.duration)}
            </span>
          </div>
          {/* Progress bar */}
          <div className="absolute inset-x-0 bottom-0 h-1.5 bg-white/15">
            <div
              className="h-full bg-[#e50914] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(4, progress.percentage))}%` }}
            />
          </div>
        </div>
        <div
          onClick={handleOpen}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && handleOpen()}
          className="cursor-pointer px-3.5 py-2.5"
        >
          <h3 className="truncate text-sm font-bold text-[#f5f5f7]">{displayTitle}</h3>
          <p className="mt-0.5 truncate text-xs text-[#a3a3b5]">
            تمت مشاهدة {progress.percentage}% · الحلقة {progress.episodeNumber} · {drama.platform}
          </p>
        </div>
      </article>
    )
  }

  return (
    <article className="group relative flex w-full flex-col overflow-hidden rounded-2xl bg-[#15151d] transition duration-300 hover:-translate-y-1 hover:bg-[#1b1b26] hover:shadow-2xl hover:shadow-black/60">
      <div
        onClick={handleOpen}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && handleOpen()}
        className="relative cursor-pointer overflow-hidden"
      >
        <SmartImage
          src={drama.poster}
          alt={displayTitle}
          fallbackTitle={displayTitle}
          aspectClass="aspect-[2/3] w-full"
          className="transition duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#15151d] via-transparent to-black/30" />

        {/* Top badges */}
        <div className="absolute inset-x-2 top-2 flex items-center justify-between gap-1">
          <RatingBadge rating={drama.rating} />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              toggleLike(drama.id)
            }}
            aria-label={state.liked ? 'إلغاء الإعجاب' : 'إعجاب'}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-md transition hover:scale-110 hover:bg-black/85"
          >
            <Heart
              className={`h-3.5 w-3.5 transition ${
                state.liked ? 'fill-[#e50914] text-[#e50914]' : 'text-white/85'
              }`}
            />
          </button>
        </div>

        {/* Play overlay on hover */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 transition duration-300 group-hover:opacity-100">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e50914]/95 text-white shadow-xl shadow-[#e50914]/40 transition group-hover:scale-110">
            <Play className="h-5 w-5 fill-white mr-[-2px]" />
          </span>
        </div>

        {/* Status badge bottom-right */}
        <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
          <span
            className={`rounded-md px-2 py-0.5 text-[10px] font-bold backdrop-blur-md ${
              drama.status === 'ongoing'
                ? 'bg-[#e50914]/90 text-white'
                : drama.status === 'upcoming'
                  ? 'bg-[#f5b301]/90 text-[#0b0b0f]'
                  : 'bg-white/15 text-white'
            }`}
          >
            {STATUS_LABELS[drama.status]}
          </span>
          {drama.isShortDrama && (
            <span className="rounded-md bg-[#f5b301]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#f5b301] backdrop-blur-md">
              قصيرة
            </span>
          )}
        </div>
      </div>

      <div
        onClick={handleOpen}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && handleOpen()}
        className={`flex flex-1 cursor-pointer flex-col justify-between ${compact ? 'p-2.5' : 'p-3'}`}
      >
        <div>
          <h3 className="line-clamp-1 text-sm font-bold text-[#f5f5f7] transition group-hover:text-white">
            {displayTitle}
          </h3>
          {getDisplaySubtitle(drama) && (
            <p className="mt-0.5 line-clamp-1 text-[11px] text-[#a3a3b5]">
              {getDisplaySubtitle(drama)}
            </p>
          )}
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] text-[#6b6b80]">
          <span>
            {drama.year} · {drama.totalEpisodes} حلقة
          </span>
          <span className="font-semibold text-[#a3a3b5]">{drama.platform}</span>
        </div>
      </div>
    </article>
  )
}
