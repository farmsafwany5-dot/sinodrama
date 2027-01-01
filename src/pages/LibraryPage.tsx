import { useEffect, useMemo, useState } from 'react'
import { Bookmark, CheckCircle2, Clock, Heart, LogIn, PlayCircle, Trash2 } from 'lucide-react'
import { DramaCard } from '../components/common/DramaCard'
import { useApp } from '../context/AppContext'
import type { LibraryTab } from '../types'

const TABS: Array<{ id: LibraryTab; label: string; icon: typeof Bookmark }> = [
  { id: 'watchlist', label: 'قائمتي', icon: Bookmark },
  { id: 'watching', label: 'أتابع حالياً', icon: PlayCircle },
  { id: 'completed', label: 'مكتمل', icon: CheckCircle2 },
  { id: 'liked', label: 'دراماتي المفضلة', icon: Heart },
  { id: 'history', label: 'آخر المشاهدات', icon: Clock },
]

export function LibraryPage() {
  const {
    dramas,
    nav,
    userStates,
    watchProgress,
    viewerUser,
    openViewerAuthModal,
    removeProgressItem,
    clearWatchHistory,
    navigate,
    confirm,
  } = useApp()
  const [activeTab, setActiveTab] = useState<LibraryTab>(nav.libraryTab ?? 'watchlist')

  useEffect(() => {
    if (nav.libraryTab) setActiveTab(nav.libraryTab)
  }, [nav.libraryTab])

  const counts = useMemo(() => {
    const c = { watchlist: 0, watching: 0, completed: 0, liked: 0, history: 0 }
    dramas.forEach((d) => {
      const st = userStates[d.id]
      if (!st) return
      if (st.status === 'watchlist') c.watchlist++
      if (st.status === 'watching') c.watching++
      if (st.status === 'completed') c.completed++
      if (st.liked) c.liked++
    })
    c.history = Object.keys(watchProgress).filter((id) => dramas.some((d) => d.id === id)).length
    return c
  }, [dramas, userStates, watchProgress])

  const filteredDramas = useMemo(() => {
    if (activeTab === 'history') return []
    return dramas.filter((d) => {
      const st = userStates[d.id]
      if (!st) return false
      if (activeTab === 'liked') return st.liked
      return st.status === activeTab
    })
  }, [activeTab, dramas, userStates])

  const historyItems = useMemo(() => {
    return Object.values(watchProgress)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((progress) => ({
        progress,
        drama: dramas.find((d) => d.id === progress.dramaId),
      }))
      .filter((x): x is { progress: typeof x.progress; drama: NonNullable<typeof x.drama> } =>
        Boolean(x.drama),
      )
  }, [dramas, watchProgress])

  const handleClearHistory = async () => {
    const ok = await confirm({
      title: 'مسح سجل المشاهدة؟',
      message: 'سيتم حذف جميع نقاط التوقف الحالية من قائمة «آخر المشاهدات».',
      confirmLabel: 'مسح السجل',
      tone: 'danger',
    })
    if (ok) clearWatchHistory()
  }

  return (
    <main className="mx-auto min-h-screen max-w-[1440px] px-4 pb-28 pt-24 sm:px-6 lg:px-10">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-black text-white sm:text-3xl">قائمتي ودراماتي المفضلة</h1>
          <p className="mt-1 text-sm text-[#a3a3b5]">
            {viewerUser
              ? 'مزامَن تلقائياً مع حسابك في Firestore عبر جميع أجهزتك'
              : 'سجّل الدخول لمزامنة قائمتك وآخر المشاهدات عبر جميع أجهزتك'}
          </p>
        </div>
        {!viewerUser && (
          <button
            type="button"
            onClick={() => openViewerAuthModal('سجّل الدخول لمزامنة قائمتك ومفضلتك عبر Firestore.')}
            className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#e50914] px-4 py-2 text-xs font-extrabold text-white shadow-lg shadow-[#e50914]/30 transition hover:bg-[#ff1f2b]"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>تسجيل الدخول للمزامنة</span>
          </button>
        )}
        {activeTab === 'history' && historyItems.length > 0 && (
          <button
            type="button"
            onClick={() => void handleClearHistory()}
            className="inline-flex w-fit items-center gap-1.5 rounded-full bg-rose-500/15 px-4 py-2 text-xs font-bold text-rose-300 transition hover:bg-rose-500/25"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>مسح السجل بالكامل</span>
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="no-scrollbar mb-7 flex gap-2 overflow-x-auto pb-1">
        {TABS.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-xs font-extrabold transition ${
                active
                  ? 'bg-[#e50914] text-white shadow-lg shadow-[#e50914]/30'
                  : 'border border-white/8 bg-[#15151d] text-[#a3a3b5] hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] tabular-nums ${
                  active ? 'bg-black/25 text-white' : 'bg-white/8 text-[#d4d4e0]'
                }`}
              >
                {counts[tab.id]}
              </span>
            </button>
          )
        })}
      </div>

      {/* Content */}
      {activeTab === 'history' ? (
        historyItems.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {historyItems.map(({ drama, progress }) => (
              <DramaCard
                key={drama.id}
                drama={drama}
                progress={progress}
                onRemoveProgress={() => removeProgressItem(drama.id)}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title="سجل المشاهدة فارغ"
            subtitle="ابدأ بمشاهدة أي حلقة ليتم حفظ موقع التوقف تلقائياً هنا."
            onExplore={() => navigate({ route: 'explore' })}
          />
        )
      ) : filteredDramas.length > 0 ? (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {filteredDramas.map((drama) => (
            <DramaCard key={drama.id} drama={drama} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="القائمة فارغة حالياً"
          subtitle="استكشف مسلسلات الدراما الصينية وأضف أعمالك المفضلة لتصل إليها بسرعة."
          onExplore={() => navigate({ route: 'explore' })}
        />
      )}
    </main>
  )
}

function EmptyState({
  title,
  subtitle,
  onExplore,
}: {
  title: string
  subtitle: string
  onExplore: () => void
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-white/8 bg-[#15151d] py-16 text-center">
      <Bookmark className="mb-3 h-10 w-10 text-[#6b6b80]" />
      <h3 className="text-base font-extrabold text-white">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-[#a3a3b5]">{subtitle}</p>
      <button
        type="button"
        onClick={onExplore}
        className="mt-5 rounded-full bg-[#e50914] px-6 py-2.5 text-xs font-extrabold text-white hover:bg-[#ff1f2b]"
      >
        استكشاف المسلسلات
      </button>
    </div>
  )
}
