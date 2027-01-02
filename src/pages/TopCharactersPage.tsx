import { useMemo, useState } from 'react'
import { Crown, Film, Heart, Medal, Search, Users } from 'lucide-react'
import { ActorAvatar } from '../components/common/ActorAvatar'
import { useApp } from '../context/AppContext'
import { aggregateCharacters } from '../utils/characters'
import { formatArabicWorksCount, formatNumber } from '../utils/format'

function formatCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

export function TopCharactersPage() {
  const { dramas, likedCharacterIds, toggleCharacterLike, openCharacter } = useApp()
  const [query, setQuery] = useState('')

  const likedSet = useMemo(() => new Set(likedCharacterIds), [likedCharacterIds])

  const ranked = useMemo(() => {
    const all = aggregateCharacters(dramas).map((actor) => ({
      ...actor,
      totalLikes: actor.baseLikes + (likedSet.has(actor.id) ? 1 : 0),
    }))
    const q = query.trim().toLowerCase()
    const filtered = q
      ? all.filter(
          (a) =>
            a.nameEn.toLowerCase().includes(q) ||
            a.nameAr.toLowerCase().includes(q) ||
            (a.role ?? '').toLowerCase().includes(q),
        )
      : all
    return filtered.sort((a, b) => b.totalLikes - a.totalLikes)
  }, [dramas, likedSet, query])

  const topThree = ranked.slice(0, 3)
  const podiumOrder = [topThree[1], topThree[0], topThree[2]].filter(Boolean)

  return (
    <main className="mx-auto min-h-screen max-w-[1200px] px-4 pb-28 pt-24 sm:px-6 lg:px-10">
      <div className="mb-6 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#f5b301]/30 bg-[#f5b301]/10 px-4 py-1 text-xs font-extrabold text-[#f5b301]">
          <Users className="h-3.5 w-3.5" />
          ترتيب الشعبية
        </span>
        <h1 className="mt-3 text-3xl font-black text-white sm:text-4xl">أفضل الممثلين</h1>
        <p className="mt-1.5 text-sm text-[#a3a3b5]">
          اضغط على أي ممثل لعرض جميع أعماله من المسلسلات والأفلام
        </p>
      </div>

      {/* Search */}
      <div className="relative mx-auto mb-8 max-w-md">
        <Search className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a3a3b5]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث عن ممثل أو دور..."
          className="h-11 w-full rounded-2xl border border-white/12 bg-[#15151d] pr-11 pl-4 text-sm text-white placeholder:text-[#6b6b80] focus:border-[#e50914] focus:outline-none"
        />
      </div>

      {/* Top 3 Podium */}
      {!query.trim() && podiumOrder.length >= 3 && (
        <section className="mb-10 grid grid-cols-3 items-end gap-2.5 sm:gap-5">
          {podiumOrder.map((actor) => {
            const rank = ranked.findIndex((a) => a.id === actor.id) + 1
            const isFirst = rank === 1
            const isSecond = rank === 2
            const liked = likedSet.has(actor.id)
            const displayName = actor.nameEn || actor.nameAr

            const accent = isFirst
              ? 'border-[#f5b301]/60 bg-gradient-to-b from-[#f5b301]/20 via-[#15151d] to-[#15151d]'
              : isSecond
                ? 'border-slate-300/40 bg-gradient-to-b from-slate-300/15 via-[#15151d] to-[#15151d]'
                : 'border-amber-700/45 bg-gradient-to-b from-amber-700/15 via-[#15151d] to-[#15151d]'

            return (
              <div
                key={actor.id}
                onClick={() => openCharacter(actor.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && openCharacter(actor.id)}
                className={`group flex cursor-pointer flex-col items-center rounded-3xl border p-3 text-center transition hover:-translate-y-1 sm:p-5 ${accent} ${
                  isFirst ? 'pb-6 shadow-2xl shadow-[#f5b301]/15 sm:pb-8' : 'pb-4'
                }`}
              >
                <div className="mb-2">
                  {isFirst ? (
                    <Crown className="h-6 w-6 fill-[#f5b301] text-[#f5b301] sm:h-7 sm:w-7" />
                  ) : (
                    <Medal
                      className={`h-5 w-5 sm:h-6 sm:w-6 ${
                        isSecond ? 'text-slate-200' : 'text-amber-500'
                      }`}
                    />
                  )}
                </div>

                <ActorAvatar
                  src={actor.profileUrl}
                  name={displayName}
                  className={
                    isFirst
                      ? 'h-16 w-16 border-2 border-[#f5b301] shadow-lg sm:h-20 sm:w-20'
                      : 'h-12 w-12 border-2 border-white/20 shadow-lg sm:h-16 sm:w-16'
                  }
                  textClassName={isFirst ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-2xl'}
                />

                <h2 className="mt-2.5 line-clamp-1 text-xs font-extrabold text-white sm:text-sm" dir="auto">
                  {displayName}
                </h2>
                {actor.role && (
                  <p className="mt-0.5 line-clamp-1 text-[10px] text-[#a3a3b5]" dir="auto">
                    {actor.role}
                  </p>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleCharacterLike(actor.id, displayName)
                  }}
                  className={`mt-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold transition sm:text-xs ${
                    liked
                      ? 'bg-[#e50914]/25 text-[#ff8b91] ring-1 ring-[#e50914]/50'
                      : 'bg-white/8 text-[#d4d4e0] hover:bg-white/15'
                  }`}
                >
                  <Heart className={`h-3 w-3 ${liked ? 'fill-[#e50914] text-[#e50914]' : ''}`} />
                  <span className="tabular-nums">{formatCount(actor.totalLikes)}</span>
                </button>
              </div>
            )
          })}
        </section>
      )}

      {/* Ranked List */}
      {ranked.length === 0 ? (
        <div className="rounded-3xl border border-white/8 bg-[#15151d] py-16 text-center">
          <Users className="mx-auto mb-3 h-10 w-10 text-[#6b6b80]" />
          <p className="text-sm font-bold text-white">لم يتم العثور على ممثلين مطابقين</p>
        </div>
      ) : (
        <section className="space-y-2.5">
          {ranked.map((actor, idx) => {
            const rank = idx + 1
            const liked = likedSet.has(actor.id)
            const displayName = actor.nameEn || actor.nameAr
            return (
              <article
                key={actor.id}
                onClick={() => openCharacter(actor.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && openCharacter(actor.id)}
                className="group flex cursor-pointer items-center gap-3 rounded-2xl border border-white/6 bg-[#15151d] p-3 transition hover:border-white/20 sm:gap-4 sm:p-4"
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-black tabular-nums ${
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

                <ActorAvatar
                  src={actor.profileUrl}
                  name={displayName}
                  className="h-12 w-12 border border-white/10"
                  textClassName="text-base"
                />

                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-extrabold text-white" dir="auto">
                    {displayName}
                  </h3>
                  <p className="truncate text-[11px] text-[#a3a3b5]" dir="auto">
                    {actor.role ? `${actor.role} · ` : ''}
                    <span className="inline-flex items-center gap-1">
                      <Film className="inline h-3 w-3" />
                      {formatArabicWorksCount(actor.dramaIds.length)}
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleCharacterLike(actor.id, displayName)
                  }}
                  aria-label={`إعجاب بـ ${displayName}`}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-extrabold transition ${
                    liked
                      ? 'border border-[#e50914]/60 bg-[#e50914]/20 text-white'
                      : 'border border-white/10 bg-white/6 text-[#d4d4e0] hover:border-[#e50914]/40 hover:text-white'
                  }`}
                >
                  <Heart className={`h-4 w-4 ${liked ? 'fill-[#e50914] text-[#e50914]' : ''}`} />
                  <span className="tabular-nums">{formatNumber(actor.totalLikes)}</span>
                </button>
              </article>
            )
          })}
        </section>
      )}
    </main>
  )
}
