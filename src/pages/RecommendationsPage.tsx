import { useMemo } from 'react'
import { Sparkles } from 'lucide-react'
import { DramaCard } from '../components/common/DramaCard'
import { useApp } from '../context/AppContext'

export function RecommendationsPage() {
  const { dramas, userStates, viewerUser, openViewerAuthModal } = useApp()

  const { preferredGenres, recommended } = useMemo(() => {
    const genreScores = new Map<string, number>()
    const interactedIds = new Set<string>()

    for (const drama of dramas) {
      const state = userStates[drama.id]
      if (!state) continue
      const weight =
        (state.liked ? 3 : 0) +
        (state.status === 'watching' || state.status === 'completed' ? 2 : 0) +
        (state.userRating && state.userRating >= 80 ? 2 : 0)
      if (weight > 0) {
        interactedIds.add(drama.id)
        for (const genre of drama.genres) {
          genreScores.set(genre, (genreScores.get(genre) ?? 0) + weight)
        }
      }
    }

    const topGenres = Array.from(genreScores.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([g]) => g)

    const ranked = dramas
      .map((drama) => {
        const matchScore = drama.genres.reduce((acc, g) => acc + (genreScores.get(g) ?? 0), 0)
        const unseenBoost = interactedIds.has(drama.id) ? 0 : 10
        return {
          drama,
          score: matchScore * 10 + unseenBoost + drama.rating * 0.5 + drama.viewsCount * 0.0001,
        }
      })
      .sort((a, b) => b.score - a.score)
      .map((x) => x.drama)

    return { preferredGenres: topGenres, recommended: ranked }
  }, [dramas, userStates])

  return (
    <main className="mx-auto min-h-screen max-w-[1440px] px-4 pb-28 pt-24 sm:px-6 lg:px-10">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f5b301]/30 bg-[#f5b301]/10 px-3 py-1 text-xs font-extrabold text-[#f5b301]">
            <Sparkles className="h-3.5 w-3.5" />
            اقتراحات ذكية مخصّصة لك
          </span>
          <h1 className="mt-2.5 text-2xl font-black text-white sm:text-3xl">التوصيات</h1>
          <p className="mt-1 text-sm text-[#a3a3b5]">
            {preferredGenres.length > 0
              ? `مبنية على ذوقك في تصنيفات: ${preferredGenres.join(' · ')}`
              : 'أفضل الترشيحات المختارة لك بناءً على التقييمات والشعبية'}
          </p>
        </div>

        {!viewerUser && (
          <button
            type="button"
            onClick={() => openViewerAuthModal('سجّل الدخول لتحصل على توصيات محفوظة ومخصّصة لحسابك.')}
            className="w-fit rounded-full bg-white/10 px-4 py-2 text-xs font-extrabold text-[#f5b301] transition hover:bg-white/15"
          >
            سجّل الدخول لتخصيص أدق
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {recommended.map((drama) => (
          <DramaCard key={drama.id} drama={drama} />
        ))}
      </div>
    </main>
  )
}
