import { useMemo } from 'react'
import { Download, HardDrive, Play } from 'lucide-react'
import { SmartImage } from '../components/common/SmartImage'
import { useApp } from '../context/AppContext'
import type { Drama, Episode } from '../types'
import { getDisplayTitle } from '../utils/dramaMeta'

interface OfflineItem {
  drama: Drama
  episode: Episode
}

export function DownloadsPage() {
  const { dramas, openDrama, navigate } = useApp()

  const offlineEpisodes = useMemo<OfflineItem[]>(() => {
    const list: OfflineItem[] = []
    for (const drama of dramas) {
      for (const episode of drama.episodes) {
        if (episode.servers.some((srv) => srv.url.startsWith('idb://local-video/'))) {
          list.push({ drama, episode })
        }
      }
    }
    return list
  }, [dramas])

  return (
    <main className="mx-auto min-h-screen max-w-[1200px] px-4 pb-28 pt-24 sm:px-6 lg:px-10">
      <div className="mb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-xs font-extrabold text-sky-300">
          <HardDrive className="h-3.5 w-3.5" />
          التخزين المحلي على جهازك
        </span>
        <h1 className="mt-2.5 text-2xl font-black text-white sm:text-3xl">تحميلاتي</h1>
        <p className="mt-1 text-sm text-[#a3a3b5]">
          الحلقات المحفوظة محلياً داخل جهازك للمشاهدة السريعة بدون إنترنت
        </p>
      </div>

      {offlineEpisodes.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-white/8 bg-[#15151d] px-6 py-16 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-400">
            <Download className="h-7 w-7" />
          </div>
          <h2 className="text-base font-extrabold text-white">لا توجد حلقات محمّلة حالياً</h2>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#a3a3b5]">
            عند إضافة ملف فيديو محلي من جهازك لأي حلقة، ستظهر هنا مباشرة لتشغيلها في أي وقت دون الحاجة للاتصال بالإنترنت.
          </p>
          <button
            type="button"
            onClick={() => navigate({ route: 'explore' })}
            className="mt-5 rounded-full bg-[#e50914] px-6 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#ff1f2b]"
          >
            تصفح الأعمال المتاحة
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {offlineEpisodes.map(({ drama, episode }) => {
            const displayTitle = getDisplayTitle(drama)
            return (
              <article
                key={`${drama.id}-${episode.id}`}
                className="flex items-center gap-3 rounded-2xl border border-white/8 bg-[#15151d] p-3 transition hover:border-white/20 sm:gap-4 sm:p-4"
              >
                <div className="h-20 w-14 shrink-0 overflow-hidden rounded-xl">
                  <SmartImage
                    src={drama.poster}
                    alt={displayTitle}
                    fallbackTitle={displayTitle}
                    aspectClass="h-full w-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-sm font-extrabold text-white">{displayTitle}</h2>
                  <p className="mt-0.5 truncate text-xs text-[#a3a3b5]">
                    الحلقة {episode.number} · {episode.titleAr}
                </p>
                <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                  <HardDrive className="h-3 w-3" />
                  محفوظ محلياً ({episode.durationMinutes} دقيقة)
                </span>
              </div>
              <button
                type="button"
                onClick={() => openDrama(drama.id, { episodeId: episode.id, autoPlay: true })}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#e50914] px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#ff1f2b]"
              >
                <Play className="h-3.5 w-3.5 fill-white" />
                <span>تشغيل</span>
                </button>
              </article>
            )
          })}
        </div>
      )}
    </main>
  )
}
