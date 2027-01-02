import { useMemo } from 'react'
import { Crown, Eye, Globe, Heart, Medal, Play, Star, Trophy } from 'lucide-react'
import { SmartImage } from '../components/common/SmartImage'
import { useApp } from '../context/AppContext'
import { STATUS_LABELS } from '../types'
import { getArabRating, getDisplayTitle } from '../utils/dramaMeta'
import { formatNumber } from '../utils/format'
import { formatRatingTen, toTenScale } from '../utils/rating'

function formatCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

export function TopRankingPage() {
  const { dramas, nav, navigate, openDrama } = useApp()
  const mode = nav.rankingMode === 'arab' ? 'arab' : 'global'

  const ranked = useMemo(() => {
    return [...dramas].sort((a, b) => {
      if (mode === 'arab') {
        return (
          toTenScale(getArabRating(b)) * 500 +
          b.likesCount -
          (toTenScale(getArabRating(a)) * 500 + a.likesCount)
        )
      }
      return (
        toTenScale(b.rating) * 500 +
        b.viewsCount * 0.01 -
        (toTenScale(a.rating) * 500 + a.viewsCount * 0.01)
      )
    })
  }, [dramas, mode])

  const getScore = (d: (typeof dramas)[number]) => (mode === 'arab' ? getArabRating(d) : d.rating)

  const topThree = ranked.slice(0, 3)
  const podiumOrder = [topThree[1], topThree[0], topThree[2]].filter(Boolean)

  return (
    <main className="mx-auto min-h-screen max-w-[1200px] px-4 pb-28 pt-24 sm:px-6 lg:px-10">
      <div className="mb-6 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#f5b301]/30 bg-[#f5b301]/10 px-4 py-1 text-xs font-extrabold text-[#f5b301]">
          <Trophy className="h-3.5 w-3.5" />
          قائمة الشرف
        </span>
        <h1 className="mt-3 text-3xl font-black text-white sm:text-4xl">
          {mode === 'arab' ? 'التقييم العربي' : 'التقييم العالمي'}
        </h1>
        <p className="mt-1.5 text-sm text-[#a3a3b5]">
          {mode === 'arab'
            ? 'أعلى أعمال الدراما الآسيوية تفضيلاً لدى الجمهور العربي حسب الإعجابات والتقييمات'
            : 'أفضل أعمال الدراما الآسيوية ترتيباً حسب التقييم العالمي والمشاهدات'}
        </p>

        {/* Ranking Mode Tabs */}
        <div className="mx-auto mt-5 inline-flex items-center gap-1 rounded-2xl border border-white/10 bg-[#15151d] p-1">
          <button
            type="button"
            onClick={() => navigate({ route: 'ranking', rankingMode: 'global' })}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              mode === 'global'
                ? 'bg-[#e50914] text-white shadow-lg shadow-[#e50914]/30'
                : 'text-[#a3a3b5] hover:text-white'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>التقييم العالمي</span>
          </button>
          <button
            type="button"
            onClick={() => navigate({ route: 'ranking', rankingMode: 'arab' })}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              mode === 'arab'
                ? 'bg-[#f5b301] text-[#0b0b0f]'
                : 'text-[#a3a3b5] hover:text-white'
            }`}
          >
            <Star className="h-3.5 w-3.5" />
            <span>التقييم العربي</span>
          </button>
        </div>
      </div>

      {/* Podium for Top 3 */}
      {podiumOrder.length >= 3 && (
        <section className="mb-12 grid grid-cols-3 items-end gap-2.5 sm:gap-5">
          {podiumOrder.map((drama) => {
            const rank = ranked.findIndex((d) => d.id === drama.id) + 1
            const isFirst = rank === 1
            const isSecond = rank === 2

            const accent = isFirst
              ? 'border-[#f5b301]/60 bg-gradient-to-b from-[#f5b301]/20 via-[#15151d] to-[#15151d]'
              : isSecond
                ? 'border-slate-300/40 bg-gradient-to-b from-slate-300/15 via-[#15151d] to-[#15151d]'
                : 'border-amber-700/45 bg-gradient-to-b from-amber-700/15 via-[#15151d] to-[#15151d]'

            const badgeColor = isFirst
              ? 'bg-[#f5b301] text-[#0b0b0f]'
              : isSecond
                ? 'bg-slate-200 text-[#0b0b0f]'
                : 'bg-amber-600 text-white'

            return (
              <div
                key={drama.id}
                onClick={() => openDrama(drama.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && openDrama(drama.id)}
                className={`group relative cursor-pointer overflow-hidden rounded-3xl border p-2.5 text-center transition duration-300 hover:-translate-y-1.5 sm:p-4 ${accent} ${
                  isFirst ? 'pb-6 shadow-2xl shadow-[#f5b301]/15 sm:pb-8' : 'pb-4'
                }`}
              >
                <div className="mb-2 flex justify-center">
                  {isFirst ? (
                    <Crown className="h-6 w-6 fill-[#f5b301] text-[#f5b301] sm:h-8 sm:w-8" />
                  ) : (
                    <Medal
                      className={`h-5 w-5 sm:h-6 sm:w-6 ${
                        isSecond ? 'text-slate-200' : 'text-amber-500'
                      }`}
                    />
                  )}
                </div>

                <div
                  className={`relative mx-auto overflow-hidden rounded-2xl ${
                    isFirst ? 'w-full max-w-[190px]' : 'w-[90%] max-w-[155px]'
                  }`}
                >
                  <SmartImage
                    src={drama.poster}
                    alt={getDisplayTitle(drama)}
                    fallbackTitle={getDisplayTitle(drama)}
                    aspectClass="aspect-[2/3]"
                    className="transition duration-500 group-hover:scale-105"
                  />
                  <span
                    className={`absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full px-3 py-0.5 text-xs font-black shadow-lg ${badgeColor}`}
                  >
                    #{rank}
                  </span>
                </div>

                <h2 className="mt-3 line-clamp-1 text-xs font-extrabold text-white sm:text-base">
                  {getDisplayTitle(drama)}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-[10px] font-bold sm:text-xs">
                  <span className="inline-flex items-center gap-1 text-[#f5b301]">
                    <Star className="h-3 w-3 fill-[#f5b301]" />
                    {formatRatingTen(getScore(drama))}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#ff6b72]">
                    <Heart className="h-3 w-3 fill-[#e50914] text-[#e50914]" />
                    {formatCount(drama.likesCount)}
                  </span>
                </div>
              </div>
            )
          })}
        </section>
      )}

      {/* Full Ranked List */}
      <section className="space-y-3">
        {ranked.map((drama, idx) => {
          const rank = idx + 1
          const displayTitle = getDisplayTitle(drama)
          return (
            <article
              key={drama.id}
              onClick={() => openDrama(drama.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && openDrama(drama.id)}
              className="group flex cursor-pointer items-center gap-3 rounded-2xl border border-white/6 bg-[#15151d] p-3 transition hover:border-white/15 hover:bg-[#1b1b26] sm:gap-5 sm:p-4"
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-black tabular-nums sm:h-11 sm:w-11 sm:text-lg ${
                  rank === 1
                    ? 'bg-[#f5b301] text-[#0b0b0f]'
                    : rank === 2
                      ? 'bg-slate-200 text-[#0b0b0f]'
                      : rank === 3
                        ? 'bg-amber-600 text-white'
                        : 'bg-white/6 text-[#a3a3b5]'
                }`}
              >
                {rank}
              </span>

              <div className="h-20 w-14 shrink-0 overflow-hidden rounded-xl sm:h-24 sm:w-16">
                <SmartImage
                  src={drama.poster}
                  alt={displayTitle}
                  fallbackTitle={displayTitle}
                  aspectClass="h-full w-full"
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-sm font-extrabold text-white sm:text-base">
                    {displayTitle}
                  </h3>
                  <span className="rounded-md bg-white/8 px-2 py-0.5 text-[10px] font-bold text-[#a3a3b5]">
                    {STATUS_LABELS[drama.status]}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-[#6b6b80]">
                  {drama.titleEn && drama.titleEn !== displayTitle ? `${drama.titleEn} · ` : ''}
                  {drama.year} · {drama.platform}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-bold">
                  <span className="inline-flex items-center gap-1 text-[#f5b301] tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-[#f5b301]" />
                    {formatRatingTen(getScore(drama))}/10
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#ff7b82] tabular-nums">
                    <Heart className="h-3.5 w-3.5 fill-[#e50914] text-[#e50914]" />
                    {formatNumber(drama.likesCount)}
                  </span>
                  <span className="hidden items-center gap-1 text-[#a3a3b5] tabular-nums sm:inline-flex">
                    <Eye className="h-3.5 w-3.5" />
                    {formatCount(drama.viewsCount)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  openDrama(drama.id, { episodeId: drama.episodes[0]?.id, autoPlay: true })
                }}
                aria-label={`تشغيل ${displayTitle}`}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/8 text-white transition group-hover:bg-[#e50914]"
              >
                <Play className="h-4 w-4 fill-white mr-[-2px]" />
              </button>
            </article>
          )
        })}
      </section>
    </main>
  )
}
