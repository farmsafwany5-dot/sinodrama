import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Clapperboard, Film, Heart, Loader2, Tv } from 'lucide-react'
import { DramaCard } from '../components/common/DramaCard'
import { SmartImage } from '../components/common/SmartImage'
import { useApp } from '../context/AppContext'
import { fetchTmdbPersonFilmography } from '../services/tmdb'
import type { TmdbPersonCredits } from '../services/tmdb'
import { aggregateCharacters, getCharacterWorks } from '../utils/characters'
import { formatRatingTen } from '../utils/rating'

interface CharacterDetailsPageProps {
  characterId: string
}

export function CharacterDetailsPage({ characterId }: CharacterDetailsPageProps) {
  const { dramas, settings, likedCharacterIds, toggleCharacterLike, navigate } = useApp()
  const [tmdbCredits, setTmdbCredits] = useState<TmdbPersonCredits | null>(null)
  const [tmdbLoading, setTmdbLoading] = useState(false)

  const character = useMemo(
    () => aggregateCharacters(dramas).find((c) => c.id === characterId),
    [characterId, dramas],
  )

  const works = useMemo(
    () => (character ? getCharacterWorks(character, dramas) : { series: [], movies: [] }),
    [character, dramas],
  )

  const liked = character ? likedCharacterIds.includes(character.id) : false

  // Optionally enrich actor filmography (TV series & Movies) from TMDB when key is configured
  useEffect(() => {
    let cancelled = false
    const apiKey = settings.tmdbApiKey.trim()
    if (!character || !apiKey) {
      setTmdbCredits(null)
      return
    }
    setTmdbLoading(true)
    void fetchTmdbPersonFilmography(character.nameEn || character.nameAr, apiKey)
      .then((data) => {
        if (!cancelled) setTmdbCredits(data)
      })
      .finally(() => {
        if (!cancelled) setTmdbLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [character, settings.tmdbApiKey])

  if (!character) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-4 pt-20 text-center">
        <h1 className="text-2xl font-black text-white">الشخصية غير موجودة</h1>
        <button
          type="button"
          onClick={() => navigate({ route: 'characters' })}
          className="mt-5 rounded-full bg-[#e50914] px-6 py-2.5 text-xs font-extrabold text-white"
        >
          العودة إلى أفضل الشخصيات
        </button>
      </main>
    )
  }

  const totalLikes = character.baseLikes + (liked ? 1 : 0)
  const totalSeriesCount = works.series.length + (tmdbCredits?.series.length ?? 0)
  const totalMoviesCount = works.movies.length + (tmdbCredits?.movies.length ?? 0)

  return (
    <main className="mx-auto min-h-screen max-w-[1360px] space-y-8 px-4 pb-28 pt-24 sm:px-6 lg:px-10">
      <button
        type="button"
        onClick={() => navigate({ route: 'characters' })}
        className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
      >
        <ArrowRight className="h-3.5 w-3.5" />
        <span>أفضل الشخصيات</span>
      </button>

      {/* Profile Header */}
      <section className="flex flex-col items-center gap-5 rounded-3xl border border-white/8 bg-gradient-to-l from-[#15151d] via-[#15151d] to-[#e50914]/15 p-6 text-center sm:flex-row sm:text-right">
        {tmdbCredits?.profileUrl ? (
          <img
            src={tmdbCredits.profileUrl}
            alt={character.nameEn || character.nameAr}
            className="h-28 w-28 shrink-0 rounded-full border-2 border-[#f5b301]/60 object-cover shadow-xl sm:h-32 sm:w-32"
          />
        ) : (
          <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-full border-2 border-white/15 bg-gradient-to-br from-[#e50914] to-[#60070e] text-4xl font-black uppercase text-white shadow-xl sm:h-32 sm:w-32">
            {(character.nameEn || character.nameAr).slice(0, 1)}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-black text-white sm:text-3xl" dir="auto">
            {character.nameEn || character.nameAr}
          </h1>
          {character.nameAr && character.nameAr !== character.nameEn && (
            <p className="mt-0.5 text-sm font-semibold text-[#a3a3b5]">{character.nameAr}</p>
          )}
          {character.role && (
            <p className="mt-1 text-xs font-bold text-[#f5b301]" dir="auto">
              أبرز دور: {character.role}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5 sm:justify-start">
            <button
              type="button"
              onClick={() => toggleCharacterLike(character.id, character.nameEn || character.nameAr)}
              className={`inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-xs font-extrabold transition ${
                liked
                  ? 'border-[#e50914]/70 bg-[#e50914]/20 text-white shadow-lg shadow-[#e50914]/20'
                  : 'border-white/15 bg-white/8 text-white hover:border-[#e50914]/50 hover:bg-white/15'
              }`}
            >
              <Heart className={`h-4 w-4 ${liked ? 'fill-[#e50914] text-[#e50914]' : ''}`} />
              <span>{liked ? 'أعجبتني' : 'إعجاب'}</span>
              <span className="rounded-full bg-black/25 px-2 py-0.5 tabular-nums">
                {totalLikes.toLocaleString('ar-EG')}
              </span>
            </button>

            <span className="rounded-full bg-white/8 px-3.5 py-2 text-xs font-bold text-[#d4d4e0]">
              المسلسلات: {totalSeriesCount}
            </span>
            <span className="rounded-full bg-white/8 px-3.5 py-2 text-xs font-bold text-[#d4d4e0]">
              الأفلام: {totalMoviesCount}
            </span>
          </div>
        </div>
      </section>

      {tmdbLoading && (
        <div className="flex items-center gap-2 text-xs font-bold text-[#a3a3b5]">
          <Loader2 className="h-4 w-4 animate-spin text-[#f5b301]" />
          <span>جارٍ جلب بقية المسلسلات والأفلام من TMDB...</span>
        </div>
      )}

      {/* SECTION 1: TV SERIES (المسلسلات) */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-black text-white sm:text-xl">
          <Tv className="h-5 w-5 text-[#e50914]" />
          <span>المسلسلات ({totalSeriesCount})</span>
        </h2>

        {works.series.length === 0 && (!tmdbCredits || tmdbCredits.series.length === 0) ? (
          <div className="rounded-2xl border border-white/8 bg-[#15151d] py-10 text-center text-xs text-[#a3a3b5]">
            لا توجد مسلسلات مسجّلة لهذا الممثل حالياً.
          </div>
        ) : (
          <div className="space-y-5">
            {works.series.length > 0 && (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {works.series.map((drama) => (
                  <DramaCard key={drama.id} drama={drama} />
                ))}
              </div>
            )}

            {tmdbCredits && tmdbCredits.series.length > 0 && (
              <div>
                <h3 className="mb-3 text-xs font-bold text-[#a3a3b5]">أعمال أخرى من TMDB (مسلسلات)</h3>
                <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {tmdbCredits.series.map((item) => (
                    <TmdbCreditCard key={`tv-${item.id}`} item={item} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* SECTION 2: MOVIES (الأفلام) */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-black text-white sm:text-xl">
          <Clapperboard className="h-5 w-5 text-[#f5b301]" />
          <span>الأفلام ({totalMoviesCount})</span>
        </h2>

        {works.movies.length === 0 && (!tmdbCredits || tmdbCredits.movies.length === 0) ? (
          <div className="rounded-2xl border border-white/8 bg-[#15151d] py-10 text-center text-xs text-[#a3a3b5]">
            لا توجد أفلام مسجّلة لهذا الممثل حالياً.
            {!settings.tmdbApiKey && (
              <span className="mt-1 block text-[11px] text-[#6b6b80]">
                عند إضافة مفتاح TMDB API من لوحة الإدارة سيتم جلب أفلامه ومسلسلاته الإضافية تلقائياً.
              </span>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {works.movies.length > 0 && (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {works.movies.map((movie) => (
                  <DramaCard key={movie.id} drama={movie} />
                ))}
              </div>
            )}

            {tmdbCredits && tmdbCredits.movies.length > 0 && (
              <div>
                <h3 className="mb-3 text-xs font-bold text-[#a3a3b5]">أعمال أخرى من TMDB (أفلام)</h3>
                <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {tmdbCredits.movies.map((item) => (
                    <TmdbCreditCard key={`mv-${item.id}`} item={item} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  )
}

function TmdbCreditCard({
  item,
}: {
  item: { id: number; title: string; year: string; poster: string; rating: number; character?: string }
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/8 bg-[#15151d]">
      <div className="relative">
        <SmartImage
          src={item.poster || '/images/blue-moon.jpg'}
          alt={item.title}
          fallbackTitle={item.title}
          aspectClass="aspect-[2/3]"
        />
        {item.rating > 0 && (
          <span className="absolute right-2 top-2 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-bold text-[#f5b301]">
            {formatRatingTen(item.rating)}
          </span>
        )}
      </div>
      <div className="p-2.5">
        <p className="truncate text-xs font-extrabold text-white" dir="auto">
          {item.title}
        </p>
        <p className="mt-0.5 flex items-center justify-between text-[10px] text-[#a3a3b5]">
          <span>{item.year || '—'}</span>
          <span className="inline-flex items-center gap-0.5">
            <Film className="h-2.5 w-2.5" />
            TMDB
          </span>
        </p>
      </div>
    </div>
  )
}
