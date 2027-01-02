import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  BarChart3,
  Bookmark,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Film,
  Heart,
  Info,
  LayoutGrid,
  List,
  Play,
  Share2,
  Star,
  Tv,
  Users,
} from 'lucide-react'
import { ActorAvatar } from '../components/common/ActorAvatar'
import { DramaCarousel } from '../components/common/DramaCarousel'
import { SmartImage } from '../components/common/SmartImage'
import { CommentsSection } from '../components/drama/CommentsSection'
import { VideoPlayer } from '../components/player/VideoPlayer'
import { useApp } from '../context/AppContext'
import {
  subscribeToDramaComments,
  subscribeToDramaLikesCount,
} from '../services/firestoreUserData'
import { LIBRARY_STATUS_LABELS, SEASON_LABELS, STATUS_LABELS } from '../types'
import type { Episode, LibraryStatus, UserComment } from '../types'
import {
  getArabRating,
  getDisplaySubtitle,
  getDisplayTitle,
  getDramaSeason,
  getEpisodeDuration,
  getRelatedDramas,
  getReleaseDay,
  getSourceMaterial,
} from '../utils/dramaMeta'
import { slugifyCharacter } from '../utils/characters'
import { formatNumber } from '../utils/format'
import { formatRatingTen, ratingToPercent, toTenScale } from '../utils/rating'
import { trackEvent } from '../services/analytics'

interface DramaDetailsPageProps {
  dramaId: string
}

type DetailsTab = 'episodes' | 'cast' | 'stats' | 'details'

const DETAILS_TABS: Array<{ id: DetailsTab; label: string; icon: typeof Users }> = [
  { id: 'cast', label: 'فريق العمل', icon: Users },
  { id: 'episodes', label: 'الحلقات', icon: Film },
  { id: 'stats', label: 'الإحصائيات', icon: BarChart3 },
  { id: 'details', label: 'التفاصيل', icon: Info },
]

export function DramaDetailsPage({ dramaId }: DramaDetailsPageProps) {
  const {
    dramas,
    nav,
    viewerUser,
    comments: localComments,
    getUserState,
    setLibraryStatus,
    toggleLike,
    likedCharacterIds,
    toggleCharacterLike,
    openCharacter,
    setUserRating,
    markEpisodeWatched,
    navigate,
    notify,
  } = useApp()

  const drama = useMemo(() => dramas.find((d) => d.id === dramaId), [dramas, dramaId])
  const playerSectionRef = useRef<HTMLDivElement>(null)
  const dramaRef = useRef(drama)
  const getUserStateRef = useRef(getUserState)

  useEffect(() => {
    dramaRef.current = drama
  }, [drama])

  useEffect(() => {
    getUserStateRef.current = getUserState
  }, [getUserState])

  const [activeTab, setActiveTab] = useState<DetailsTab>('episodes')
  const [selectedEpId, setSelectedEpId] = useState<string | null>(nav.episodeId ?? null)
  const [showPlayer, setShowPlayer] = useState<boolean>(Boolean(nav.autoOpenPlayer))
  const [episodeView, setEpisodeView] = useState<'grid' | 'list'>('grid')
  const [ratingDraft, setRatingDraft] = useState<number>(8)
  const [cloudComments, setCloudComments] = useState<UserComment[]>([])
  const [cloudLikesCount, setCloudLikesCount] = useState<number>(0)

  const userState = drama ? getUserState(drama.id) : null

  // Always jump INSTANTLY to the very top when opening any drama page from anywhere on Home
  useEffect(() => {
    const scrollTopInstant = () => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
      document.documentElement.scrollTop = 0
      document.body.scrollTop = 0
      const mainEl = document.querySelector('main')
      if (mainEl) mainEl.scrollTop = 0
    }
    scrollTopInstant()
    const raf = window.requestAnimationFrame(scrollTopInstant)
    return () => window.cancelAnimationFrame(raf)
  }, [dramaId, nav.route])

  // Reset player state ONLY when navigating to a different drama or explicit nav autoplay trigger.
  // Never depend on getUserState (which changes identity when setLibraryStatus runs on first Episode 1 click!).
  useEffect(() => {
    const currentDrama = dramaRef.current
    if (!currentDrama) return
    const targetEp =
      nav.episodeId && currentDrama.episodes.some((e) => e.id === nav.episodeId)
        ? nav.episodeId
        : currentDrama.episodes[0]?.id ?? null
    setSelectedEpId(targetEp)
    setShowPlayer(Boolean(nav.autoOpenPlayer))
    if (nav.autoOpenPlayer) setActiveTab('episodes')
    const existing = getUserStateRef.current(currentDrama.id).userRating
    setRatingDraft(Math.max(1, Math.round(toTenScale(existing ?? currentDrama.rating))))
  }, [dramaId, nav.autoOpenPlayer, nav.episodeId])

  // Real-time Firestore subscriptions for public comments & live likes count
  useEffect(() => {
    const unsubComments = subscribeToDramaComments(dramaId, setCloudComments)
    const unsubLikes = subscribeToDramaLikesCount(dramaId, setCloudLikesCount)
    return () => {
      unsubComments()
      unsubLikes()
    }
  }, [dramaId])

  const activeEpisode: Episode | undefined = useMemo(() => {
    if (!drama) return undefined
    return drama.episodes.find((e) => e.id === selectedEpId) ?? drama.episodes[0]
  }, [drama, selectedEpId])

  // Merge cloud comments with local comments (deduplicated by id)
  const allDramaComments = useMemo(() => {
    const map = new Map<string, UserComment>()
    for (const c of localComments) {
      if (c.dramaId === dramaId) map.set(c.id, c)
    }
    for (const c of cloudComments) {
      map.set(c.id, c)
    }
    return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [cloudComments, dramaId, localComments])

  const generalComments = useMemo(
    () => allDramaComments.filter((c) => !c.episodeId),
    [allDramaComments],
  )

  const episodeComments = useMemo(
    () =>
      activeEpisode
        ? allDramaComments.filter((c) => c.episodeId === activeEpisode.id)
        : [],
    [activeEpisode, allDramaComments],
  )

  const relatedDramas = useMemo(
    () => (drama ? getRelatedDramas(drama, dramas) : []),
    [drama, dramas],
  )

  if (!drama || !userState) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-4 pt-20 text-center">
        <h1 className="text-2xl font-black text-white">العمل غير موجود</h1>
        <p className="mt-2 text-sm text-[#a3a3b5]">
          ربما تم حذف هذا العمل أو تغيير رابطه.
        </p>
        <button
          type="button"
          onClick={() => navigate({ route: 'home' })}
          className="mt-5 rounded-full bg-[#e50914] px-6 py-2.5 text-sm font-bold text-white"
        >
          العودة إلى الرئيسية
        </button>
      </main>
    )
  }

  const epDuration = getEpisodeDuration(drama)
  const displayTitle = getDisplayTitle(drama)
  const sourceMaterial = getSourceMaterial(drama)
  const season = getDramaSeason(drama)
  const releaseDay = getReleaseDay(drama)
  const arabRating = getArabRating(drama)
  const displayLikesCount =
    cloudLikesCount > 0
      ? Math.max(0, drama.likesCount + cloudLikesCount - (userState.liked ? 1 : 0))
      : drama.likesCount
  const watchedSet = new Set(userState.watchedEpisodeIds)

  const handlePlayEpisode = (ep: Episode) => {
    setSelectedEpId(ep.id)
    setActiveTab('episodes')
    setShowPlayer(true)
    trackEvent('play_episode', { drama_id: drama.id, episode_number: ep.number })
    // Never trigger requireViewerAuth / UserAuthModal silently behind the fullscreen player for guests
    if (viewerUser && userState.status === 'none') {
      setLibraryStatus(drama.id, 'watching')
    }
  }

  const handleShare = async () => {
    const shareData = {
      title: `${displayTitle} | سينو دراما`,
      text: `شاهد «${displayTitle}» (${drama.year}) على سينو دراما`,
      url: window.location.href,
    }
    try {
      if (navigator.share) {
        await navigator.share(shareData)
      } else {
        await navigator.clipboard.writeText(window.location.href)
        notify('success', 'تم نسخ رابط العمل للمشاركة')
      }
    } catch {
      notify('info', 'تم إلغاء المشاركة')
    }
  }

  return (
    <main className="min-h-screen pb-28">
      {/* Backdrop Hero Header */}
      <section className="relative overflow-hidden bg-[#0b0b0f] pb-8 pt-24">
        <div className="absolute inset-0">
          <SmartImage
            src={drama.backdrop || drama.poster}
            alt={displayTitle}
            fallbackTitle={displayTitle}
            priority
            aspectClass="h-full w-full"
            className="h-full w-full object-cover object-[center_20%] opacity-45 blur-[2px]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0f] via-[#0b0b0f]/82 to-[#0b0b0f]/60" />
          <div className="absolute inset-0 bg-gradient-to-l from-[#0b0b0f] via-[#0b0b0f]/55 to-transparent" />
        </div>

        <div className="relative z-10 mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-10">
          <button
            type="button"
            onClick={() => navigate({ route: 'home' })}
            className="mb-5 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-bold text-white backdrop-blur-md transition hover:bg-white/20"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            <span>رجوع</span>
          </button>

          <div className="flex flex-col gap-6 md:flex-row md:items-end">
            {/* Poster */}
            <div className="w-36 shrink-0 overflow-hidden rounded-2xl shadow-2xl shadow-black/70 ring-1 ring-white/15 sm:w-48 md:w-56">
              <SmartImage
                src={drama.poster}
                alt={displayTitle}
                fallbackTitle={displayTitle}
                aspectClass="aspect-[2/3]"
                priority
              />
            </div>

            {/* Info */}
            <div className="flex-1 text-right">
              <div className="mb-2.5 flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className="rounded-md bg-[#e50914] px-2.5 py-1 text-white">
                  {STATUS_LABELS[drama.status]}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-[#f5b301]/15 px-2.5 py-1 text-[#f5b301]">
                  <Star className="h-3.5 w-3.5 fill-[#f5b301]" />
                  عالمي: {formatRatingTen(drama.rating)}/10
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2.5 py-1 text-emerald-300">
                  <Star className="h-3.5 w-3.5 fill-emerald-300" />
                  عربي: {formatRatingTen(arabRating)}/10
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1 text-white/90">
                  <Calendar className="h-3.5 w-3.5" />
                  {drama.year}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1 text-white/90">
                  <Clock className="h-3.5 w-3.5" />
                  {epDuration} دقيقة
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1 text-white/90">
                  <BookOpen className="h-3.5 w-3.5" />
                  {sourceMaterial}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1 text-white/90">
                  <Tv className="h-3.5 w-3.5" />
                  {drama.platform}
                </span>
              </div>

              <h1 className="text-2xl font-black text-white sm:text-4xl lg:text-5xl">
                {displayTitle}
              </h1>
              {getDisplaySubtitle(drama) && (
                <p className="mt-1 text-sm font-semibold text-[#a3a3b5] sm:text-base">
                  {getDisplaySubtitle(drama)}
                </p>
              )}

              {/* Genres */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {drama.genres.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => navigate({ route: 'explore', exploreGenre: g })}
                    className="rounded-full border border-white/12 bg-white/6 px-3 py-1 text-xs font-semibold text-[#d4d4e0] transition hover:border-[#e50914] hover:text-white"
                  >
                    {g}
                  </button>
                ))}
              </div>

              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#d4d4e0]">
                {drama.synopsis}
              </p>

              {/* Action Buttons */}
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                {activeEpisode && (
                  <button
                    type="button"
                    onClick={() => handlePlayEpisode(activeEpisode)}
                    className="inline-flex items-center gap-2 rounded-full bg-[#e50914] px-6 py-3 text-sm font-extrabold text-white shadow-xl shadow-[#e50914]/35 transition hover:bg-[#ff1f2b]"
                  >
                    <Play className="h-4 w-4 fill-white" />
                    <span>
                      {showPlayer ? `جاري عرض الحلقة ${activeEpisode.number}` : 'مشاهدة الآن'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => toggleLike(drama.id)}
                  className={`inline-flex items-center gap-2 rounded-full border px-4 py-3 text-xs font-extrabold transition ${
                    userState.liked
                      ? 'border-[#e50914]/70 bg-[#e50914]/20 text-white shadow-lg shadow-[#e50914]/20'
                      : 'border-white/15 bg-white/8 text-white hover:border-[#e50914]/50 hover:bg-white/15'
                  }`}
                >
                  <Heart
                    className={`h-4 w-4 transition ${
                      userState.liked ? 'scale-110 fill-[#e50914] text-[#e50914]' : ''
                    }`}
                  />
                  <span>{userState.liked ? 'أعجبني' : 'إعجاب'}</span>
                  <span className="rounded-full bg-black/25 px-2 py-0.5 tabular-nums">
                    {formatNumber(displayLikesCount)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-3 text-xs font-bold text-white transition hover:bg-white/15"
                >
                  <Share2 className="h-4 w-4" />
                  <span>مشاركة</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1360px] space-y-6 px-4 sm:px-6 lg:px-10">
        {/* Top Anime Slayer-style Navigation Tabs */}
        <nav
          aria-label="أقسام تفاصيل العمل"
          className="grid grid-cols-4 gap-1.5 border-b border-white/10 pb-3 pt-2 sm:flex sm:gap-2"
        >
          {DETAILS_TABS.map((tab) => {
            const Icon = tab.icon
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex flex-col items-center justify-center gap-1 rounded-2xl px-1.5 py-2 text-[10px] font-extrabold transition sm:flex-row sm:gap-2 sm:px-5 sm:py-2.5 sm:text-sm ${
                  active
                    ? 'bg-[#e50914] text-white shadow-lg shadow-[#e50914]/30'
                    : 'border border-white/8 bg-[#15151d] text-[#a3a3b5] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            )
          })}
        </nav>

        {/* Video Player (shown when user plays an episode) */}
        {showPlayer && activeEpisode && (
          <section ref={playerSectionRef} className="w-full max-w-none scroll-mt-24 overflow-x-clip pt-1">
            <VideoPlayer
              drama={drama}
              episode={activeEpisode}
              onSelectEpisode={(ep) => setSelectedEpId(ep.id)}
              onClose={() => setShowPlayer(false)}
            />
          </section>
        )}

        {/* TAB 1: EPISODES (+ dedicated Episode Comments!) */}
        {activeTab === 'episodes' && (
          <div className="space-y-6">
            <section className="rounded-3xl border border-white/8 bg-[#15151d] p-4 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-white">
                    الحلقات المتوفرة ({drama.episodes.length})
                  </h2>
                  <p className="text-xs text-[#a3a3b5]">
                    تمت مشاهدة {watchedSet.size} من أصل {drama.episodes.length} حلقة متوفرة
                  </p>
                </div>
                <div className="flex items-center gap-1 rounded-xl bg-[#0b0b0f] p-1">
                  <button
                    type="button"
                    onClick={() => setEpisodeView('grid')}
                    className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      episodeView === 'grid' ? 'bg-[#e50914] text-white' : 'text-[#a3a3b5]'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span>شبكة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEpisodeView('list')}
                    className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      episodeView === 'list' ? 'bg-[#e50914] text-white' : 'text-[#a3a3b5]'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    <span>قائمة</span>
                  </button>
                </div>
              </div>

              {drama.episodes.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#a3a3b5]">
                  لم تُضَف حلقات بعد. يمكنك إضافتها لاحقاً من لوحة الإدارة.
                </p>
              ) : episodeView === 'grid' ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {drama.episodes.map((ep) => {
                    const isActive = activeEpisode?.id === ep.id
                    const isWatched = watchedSet.has(ep.id)
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => handlePlayEpisode(ep)}
                        className={`group relative flex flex-col items-start rounded-2xl border p-3.5 text-right transition ${
                          isActive
                            ? 'border-[#e50914] bg-[#e50914]/15 shadow-lg shadow-[#e50914]/15'
                            : isWatched
                              ? 'border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-400/60'
                              : 'border-white/8 bg-[#0b0b0f]/75 hover:border-white/25 hover:bg-white/6'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className="text-lg font-black text-white tabular-nums">
                            {ep.number}
                          </span>
                          {isWatched ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          ) : (
                            <Play className="h-4 w-4 text-[#a3a3b5] transition group-hover:text-[#e50914]" />
                          )}
                        </div>
                        <span className="mt-1 line-clamp-1 text-xs font-bold text-[#d4d4e0]">
                          {ep.titleAr}
                        </span>
                        <span className="mt-1 flex items-center gap-1 text-[10px] text-[#6b6b80]">
                          <Clock className="h-3 w-3" />
                          {ep.durationMinutes} دقيقة
                        </span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="space-y-2">
                  {drama.episodes.map((ep) => {
                    const isActive = activeEpisode?.id === ep.id
                    const isWatched = watchedSet.has(ep.id)
                    return (
                      <div
                        key={ep.id}
                        className={`flex items-center gap-3 rounded-2xl border p-3 transition ${
                          isActive
                            ? 'border-[#e50914] bg-[#e50914]/15'
                            : 'border-white/6 bg-[#0b0b0f]/65 hover:border-white/20'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handlePlayEpisode(ep)}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/8 text-white transition hover:bg-[#e50914]"
                        >
                          <Play className="h-4 w-4 fill-white mr-[-2px]" />
                        </button>
                        <div
                          onClick={() => handlePlayEpisode(ep)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => e.key === 'Enter' && handlePlayEpisode(ep)}
                          className="min-w-0 flex-1 cursor-pointer"
                        >
                          <p className="truncate text-sm font-bold text-white">{ep.titleAr}</p>
                          <p className="text-[11px] text-[#a3a3b5]">
                            {ep.durationMinutes} دقيقة · {ep.servers.length} سيرفر ·{' '}
                            {ep.subtitles?.length ?? 0} ترجمة
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => markEpisodeWatched(drama.id, ep.id, !isWatched)}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${
                            isWatched
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-white/6 text-[#a3a3b5] hover:text-white'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">
                            {isWatched ? 'تمت المشاهدة' : 'تحديد كمُشاهدة'}
                          </span>
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>

            {/* Per-Episode Dedicated Comments Section */}
            {activeEpisode && (
              <CommentsSection
                dramaId={drama.id}
                episodeId={activeEpisode.id}
                title={`تعليقات الحلقة ${activeEpisode.number}`}
                placeholder={`شارك رأيك حول أحداث الحلقة ${activeEpisode.number}...`}
                comments={episodeComments}
                compact
              />
            )}
          </div>
        )}

        {/* TAB 2: CAST (فريق العمل) */}
        {activeTab === 'cast' && (
          <section className="rounded-3xl border border-white/8 bg-[#15151d] p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-white">
                <Users className="h-5 w-5 text-[#f5b301]" />
                <span>الممثلون وفريق العمل</span>
              </h2>
              <button
                type="button"
                onClick={() => navigate({ route: 'characters' })}
                className="rounded-full bg-white/8 px-3.5 py-1.5 text-xs font-bold text-[#f5b301] transition hover:bg-white/15"
              >
                أفضل الممثلين
              </button>
            </div>
            {drama.cast.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#a3a3b5]">
                لم تُضَف بيانات الممثلين وفريق العمل بعد.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {drama.cast.map((member) => {
                  const charId = slugifyCharacter(member.nameEn, member.nameAr)
                  const isCharLiked = likedCharacterIds.includes(charId)
                  const displayName = member.nameEn || member.nameAr
                  const subLabel =
                    member.nameAr && member.nameAr !== member.nameEn
                      ? member.role
                        ? `${member.nameAr} · ${member.role}`
                        : member.nameAr
                      : member.role || ''
                  return (
                    <div
                      key={`${member.nameAr}-${member.nameEn}-${member.role ?? ''}`}
                      onClick={() => openCharacter(charId)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && openCharacter(charId)}
                      className="flex cursor-pointer items-center gap-3 rounded-2xl border border-white/6 bg-[#0b0b0f]/75 p-3 transition hover:border-[#f5b301]/40"
                    >
                      <ActorAvatar
                        src={member.profileUrl}
                        name={displayName}
                        className="h-11 w-11 border border-white/10"
                        textClassName="text-sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-white" dir="auto">
                          {displayName}
                        </p>
                        {subLabel && (
                          <p className="truncate text-[11px] text-[#a3a3b5]" dir="auto">
                            {subLabel}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleCharacterLike(charId, member.nameEn || member.nameAr)
                        }}
                        aria-label={`إعجاب بـ ${member.nameEn || member.nameAr}`}
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
                          isCharLiked
                            ? 'bg-[#e50914]/20 text-[#e50914]'
                            : 'bg-white/6 text-[#a3a3b5] hover:bg-white/12 hover:text-white'
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${isCharLiked ? 'fill-[#e50914]' : ''}`} />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: STATS (الإحصائيات) */}
        {activeTab === 'stats' && (
          <section className="rounded-3xl border border-white/8 bg-[#15151d] p-5 sm:p-6">
            <h2 className="mb-5 flex items-center gap-2 text-lg font-extrabold text-white">
              <BarChart3 className="h-5 w-5 text-[#f5b301]" />
              إحصائيات العمل
            </h2>

            <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile
                label="التقييم العالمي"
                value={`${formatRatingTen(drama.rating)}/10`}
                accent="text-[#f5b301]"
              />
              <StatTile
                label="التقييم العربي"
                value={`${formatRatingTen(arabRating)}/10`}
                accent="text-emerald-300"
              />
              <StatTile
                label="إجمالي الإعجابات"
                value={formatNumber(displayLikesCount)}
                accent="text-[#ff6b72]"
              />
              <StatTile
                label="إجمالي المشاهدات"
                value={formatNumber(drama.viewsCount)}
                accent="text-sky-300"
              />
            </div>

            <div className="space-y-4">
              <ProgressMetric
                label="مؤشر التقييم العالمي"
                percent={ratingToPercent(drama.rating)}
                barClass="bg-[#f5b301]"
              />
              <ProgressMetric
                label="مؤشر التقييم العربي"
                percent={ratingToPercent(arabRating)}
                barClass="bg-emerald-400"
              />
              <ProgressMetric
                label="نسبة تقدمك في المشاهدة"
                percent={
                  drama.episodes.length > 0
                    ? Math.round((watchedSet.size / drama.episodes.length) * 100)
                    : 0
                }
                barClass="bg-[#e50914]"
              />
            </div>
          </section>
        )}

        {/* TAB 4: DETAILS (التفاصيل) */}
        {activeTab === 'details' && (
          <section className="rounded-3xl border border-white/8 bg-[#15151d] p-5 sm:p-6">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-extrabold text-white">
              <Info className="h-5 w-5 text-sky-400" />
              تفاصيل العمل
            </h2>
            <p className="mb-5 text-sm leading-7 text-[#d4d4e0]">{drama.synopsis}</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <DetailRow label="العنوان العربي" value={drama.titleAr} />
              <DetailRow label="العنوان الإنجليزي" value={drama.titleEn} />
              {drama.originalTitle && (
                <DetailRow label="الاسم الأصلي" value={drama.originalTitle} />
              )}
              <DetailRow label="سنة الإنتاج" value={String(drama.year)} />
              <DetailRow label="الموسم" value={`${SEASON_LABELS[season]} ${drama.year}`} />
              <DetailRow label="مصدر العمل" value={sourceMaterial} />
              <DetailRow label="مدة الحلقة" value={`${epDuration} دقيقة`} />
              <DetailRow label="عدد الحلقات" value={`${drama.totalEpisodes} حلقة`} />
              <DetailRow label="الحالة" value={STATUS_LABELS[drama.status]} />
              <DetailRow label="الشبكة / المنصة" value={drama.platform} />
              <DetailRow label="يوم العرض الأسبوعي" value={releaseDay} />
              <DetailRow label="التصنيفات" value={drama.genres.join(' · ')} />
            </div>
          </section>
        )}

        {/* Library Status & Personal Rating Controls */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="rounded-2xl border border-white/8 bg-[#15151d] p-5 lg:col-span-6">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-white">
              <Bookmark className="h-4 w-4 text-[#e50914]" />
              حالة المتابعة في قائمتي
            </h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(['watching', 'watchlist', 'completed', 'none'] as LibraryStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setLibraryStatus(drama.id, st)}
                  className={`rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                    userState.status === st
                      ? 'bg-[#e50914] text-white shadow-md shadow-[#e50914]/30'
                      : 'bg-white/6 text-[#a3a3b5] hover:bg-white/12 hover:text-white'
                  }`}
                >
                  {LIBRARY_STATUS_LABELS[st]}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#15151d] p-5 lg:col-span-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-white">
                <Star className="h-4 w-4 fill-[#f5b301] text-[#f5b301]" />
                تقييمك الشخصي (1 إلى 10)
              </h2>
              <span className="rounded-full bg-[#f5b301]/15 px-3 py-0.5 text-sm font-black text-[#f5b301] tabular-nums">
                {ratingDraft}/10
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={1}
                max={10}
                step={1}
                value={ratingDraft}
                onChange={(e) => setRatingDraft(Number.parseInt(e.target.value, 10))}
                className="sino-range gold-range flex-1"
                aria-label="تقييم العمل من 1 إلى 10"
              />
              <button
                type="button"
                onClick={() => setUserRating(drama.id, ratingDraft)}
                className="rounded-xl bg-[#f5b301] px-4 py-2 text-xs font-extrabold text-[#0b0b0f] transition hover:bg-[#ffcf4a]"
              >
                حفظ التقييم
              </button>
            </div>
          </div>
        </section>

        {/* General Drama Comments Section */}
        <CommentsSection
          dramaId={drama.id}
          title="تعليقات العمل"
          placeholder="اكتب رأيك أو تقييمك العام حول هذا المسلسل..."
          comments={generalComments}
          userRating={userState.userRating ?? ratingDraft}
        />
      </div>

      {/* Related Works (ذات صلة) */}
      {relatedDramas.length > 0 && (
        <div className="mx-auto mt-8 max-w-[1440px]">
          <DramaCarousel title="ذات صلة" dramas={relatedDramas} />
        </div>
      )}
    </main>
  )
}

function StatTile({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-[#0b0b0f]/75 p-4 text-center">
      <p className={`text-xl font-black tabular-nums sm:text-2xl ${accent}`}>{value}</p>
      <p className="mt-1 text-xs font-semibold text-[#a3a3b5]">{label}</p>
    </div>
  )
}

function ProgressMetric({
  label,
  percent,
  barClass,
}: {
  label: string
  percent: number
  barClass: string
}) {
  const safe = Math.min(100, Math.max(0, percent))
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
        <span className="text-[#d4d4e0]">{label}</span>
        <span className="tabular-nums text-white">{safe}%</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-white/8">
        <div className={`h-full rounded-full transition-all duration-500 ${barClass}`} style={{ width: `${safe}%` }} />
      </div>
    </div>
  )
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/6 bg-[#0b0b0f]/70 px-4 py-3">
      <span className="block text-[11px] font-bold text-[#6b6b80]">{label}</span>
      <span className="mt-0.5 block text-sm font-bold text-white" dir="auto">
        {value}
      </span>
    </div>
  )
}
