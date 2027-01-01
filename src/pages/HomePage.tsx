import { useMemo } from 'react'
import { CheckCircle2, Clock, Flame, Heart, PlayCircle, Sparkles, Swords } from 'lucide-react'
import { DramaCard } from '../components/common/DramaCard'
import { DramaCarousel } from '../components/common/DramaCarousel'
import { HeroSlider } from '../components/home/HeroSlider'
import { useApp } from '../context/AppContext'

export function HomePage() {
  const { dramas, watchProgress, removeProgressItem, clearWatchHistory, navigate, confirm } =
    useApp()

  const featuredDramas = useMemo(() => {
    const flagged = dramas.filter((d) => d.featured)
    return flagged.length > 0 ? flagged : dramas.slice(0, 3)
  }, [dramas])

  const continueWatching = useMemo(() => {
    return Object.values(watchProgress)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((prog) => ({
        progress: prog,
        drama: dramas.find((d) => d.id === prog.dramaId),
      }))
      .filter((item): item is { progress: typeof item.progress; drama: NonNullable<typeof item.drama> } =>
        Boolean(item.drama),
      )
  }, [dramas, watchProgress])

  const latest = useMemo(
    () => [...dramas].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [dramas],
  )
  const mostWatched = useMemo(
    () => [...dramas].sort((a, b) => b.viewsCount - a.viewsCount),
    [dramas],
  )
  const romance = useMemo(
    () => dramas.filter((d) => d.genres.includes('رومانسي')),
    [dramas],
  )
  const historicalWuxia = useMemo(
    () =>
      dramas.filter(
        (d) =>
          d.genres.includes('تاريخي') ||
          d.genres.includes('فانتازيا (Xianxia)') ||
          d.genres.includes('فنون قتالية (Wuxia)'),
      ),
    [dramas],
  )
  const shortDramas = useMemo(
    () => dramas.filter((d) => d.isShortDrama || d.genres.includes('دراما قصيرة')),
    [dramas],
  )
  const completedDramas = useMemo(
    () => dramas.filter((d) => d.status === 'completed'),
    [dramas],
  )

  return (
    <main className="pb-12">
      <HeroSlider dramas={featuredDramas} />

      <div className="mx-auto max-w-[1440px]">
        {/* Continue Watching Section */}
        {continueWatching.length > 0 && (
          <section className="py-6">
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 lg:px-10">
              <div className="flex items-center gap-2.5">
                <PlayCircle className="h-5 w-5 text-[#e50914]" />
                <div>
                  <h2 className="text-lg font-extrabold text-white sm:text-xl">أكمل المشاهدة</h2>
                  <p className="text-xs text-[#a3a3b5]">استأنف من آخر لحظة توقفت عندها</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await confirm({
                      title: 'مسح قائمة «أكمل المشاهدة»؟',
                      message: 'سيتم مسح جميع الحلقات المحفوظة من قائمة المتابعة الحالية.',
                      confirmLabel: 'مسح الكل',
                      tone: 'danger',
                    })
                    if (ok) clearWatchHistory()
                  }}
                  className="text-xs font-bold text-rose-300 transition hover:text-rose-200"
                >
                  مسح الكل
                </button>
                <button
                  type="button"
                  onClick={() => navigate({ route: 'library' })}
                  className="text-xs font-bold text-[#a3a3b5] transition hover:text-white"
                >
                  عرض السجل
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3.5 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-3 lg:px-10 xl:grid-cols-4">
              {continueWatching.slice(0, 4).map(({ drama, progress }) => (
                <DramaCard
                  key={drama.id}
                  drama={drama}
                  progress={progress}
                  onRemoveProgress={() => removeProgressItem(drama.id)}
                />
              ))}
            </div>
          </section>
        )}

        <DramaCarousel
          title="أحدث الإضافات"
          subtitle="أجدد مسلسلات الدراما الصينية المضافة للمنصة"
          dramas={latest}
          icon={<Sparkles className="h-5 w-5" />}
          onViewAll={() => navigate({ route: 'explore' })}
        />

        <DramaCarousel
          title="الأكثر مشاهدة"
          subtitle="الأعمال الأعلى شعبية وتفاعلاً هذا الموسم"
          dramas={mostWatched}
          icon={<Flame className="h-5 w-5" />}
          onViewAll={() => navigate({ route: 'ranking' })}
        />

        <DramaCarousel
          title="تاريخي وفانتازيا (Wuxia / Xianxia)"
          subtitle="ملاحم السيف والخلود وأروقة القصور الإمبراطورية"
          dramas={historicalWuxia}
          icon={<Swords className="h-5 w-5 text-[#f5b301]" />}
          onViewAll={() => navigate({ route: 'explore', exploreGenre: 'فانتازيا (Xianxia)' })}
        />

        <DramaCarousel
          title="رومانسي"
          subtitle="قصص حب دافئة ومشاعر تخطف الأنفاس"
          dramas={romance}
          icon={<Heart className="h-5 w-5" />}
          onViewAll={() => navigate({ route: 'explore', exploreGenre: 'رومانسي' })}
        />

        <DramaCarousel
          title="دراما قصيرة (Short Dramas)"
          subtitle="حلقات سريعة وممتعة للمشاهدة في أي وقت"
          dramas={shortDramas}
          icon={<Clock className="h-5 w-5 text-[#f5b301]" />}
          onViewAll={() => navigate({ route: 'explore', exploreGenre: 'دراما قصيرة' })}
        />

        <DramaCarousel
          title="مسلسلات مكتملة"
          subtitle="شاهد جميع الحلقات دفعة واحدة دون انتظار"
          dramas={completedDramas}
          icon={<CheckCircle2 className="h-5 w-5 text-emerald-400" />}
          onViewAll={() => navigate({ route: 'explore' })}
        />
      </div>
    </main>
  )
}
