import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Clock,
  Eye,
  Heart,
  LayoutGrid,
  List,
  MessageSquare,
  Play,
  Send,
  Share2,
  Star,
  Trash2,
  Users,
} from 'lucide-react'
import { DramaCarousel } from '../components/common/DramaCarousel'
import { SmartImage } from '../components/common/SmartImage'
import { VideoPlayer } from '../components/player/VideoPlayer'
import { useApp } from '../context/AppContext'
import { LIBRARY_STATUS_LABELS, STATUS_LABELS } from '../types'
import type { Episode, LibraryStatus } from '../types'

interface DramaDetailsPageProps {
  dramaId: string
}

export function DramaDetailsPage({ dramaId }: DramaDetailsPageProps) {
  const {
    dramas,
    nav,
    comments,
    getUserState,
    setLibraryStatus,
    toggleLike,
    setUserRating,
    markEpisodeWatched,
    addComment,
    deleteComment,
    navigate,
    notify,
  } = useApp()

  const drama = useMemo(() => dramas.find((d) => d.id === dramaId), [dramas, dramaId])
  const playerSectionRef = useRef<HTMLDivElement>(null)

  const [selectedEpId, setSelectedEpId] = useState<string | null>(nav.episodeId ?? null)
  const [showPlayer, setShowPlayer] = useState<boolean>(Boolean(nav.autoOpenPlayer))
  const [episodeView, setEpisodeView] = useState<'grid' | 'list'>('grid')
  const [ratingDraft, setRatingDraft] = useState<number>(85)
  const [commentText, setCommentText] = useState('')

  const userState = drama ? getUserState(drama.id) : null

  useEffect(() => {
    if (!drama) return
    const targetEp =
      nav.episodeId && drama.episodes.some((e) => e.id === nav.episodeId)
        ? nav.episodeId
        : drama.episodes[0]?.id ?? null
    setSelectedEpId(targetEp)
    setShowPlayer(Boolean(nav.autoOpenPlayer))
    setRatingDraft(getUserState(drama.id).userRating ?? drama.rating)
  }, [drama, getUserState, nav.autoOpenPlayer, nav.episodeId])

  useEffect(() => {
    if (showPlayer && playerSectionRef.current) {
      window.setTimeout(() => {
        playerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 150)
    }
  }, [showPlayer, selectedEpId])

  const activeEpisode: Episode | undefined = useMemo(() => {
    if (!drama) return undefined
    return drama.episodes.find((e) => e.id === selectedEpId) ?? drama.episodes[0]
  }, [drama, selectedEpId])

  const dramaComments = useMemo(
    () => comments.filter((c) => c.dramaId === dramaId),
    [comments, dramaId],
  )

  const relatedDramas = useMemo(() => {
    if (!drama) return []
    return dramas
      .filter(
        (d) =>
          d.id !== drama.id && d.genres.some((g) => drama.genres.includes(g)),
      )
      .slice(0, 6)
  }, [drama, dramas])

  if (!drama || !userState) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-4 pt-20 text-center">
        <h1 className="text-2xl font-black text-white">المسلسل غير موجود</h1>
        <p className="mt-2 text-sm text-[#a3a3b5]">
          ربما تم حذف هذا المسلسل أو تغيير رابطه.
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

  const handlePlayEpisode = (ep: Episode) => {
    setSelectedEpId(ep.id)
    setShowPlayer(true)
    if (userState.status === 'none') {
      setLibraryStatus(drama.id, 'watching')
    }
  }

  const handleShare = async () => {
    const shareData = {
      title: `${drama.titleAr} | سينو دراما`,
      text: `شاهد مسلسل «${drama.titleAr}» (${drama.year}) على سينو دراما`,
      url: window.location.href,
    }
    try {
      if (navigator.share) {
        await navigator.share(shareData)
      } else {
        await navigator.clipboard.writeText(window.location.href)
        notify('success', 'تم نسخ رابط المسلسل للمشاركة')
      }
    } catch {
      notify('info', 'تم إلغاء المشاركة')
    }
  }

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault()
    if (!commentText.trim()) return
    addComment(drama.id, commentText, userState.userRating ?? ratingDraft)
    setCommentText('')
  }

  const watchedSet = new Set(userState.watchedEpisodeIds)

  return (
    <main className="min-h-screen pb-28">
      {/* Backdrop Hero Header */}
      <section className="relative overflow-hidden bg-[#0b0b0f] pb-10 pt-24">
        <div className="absolute inset-0">
          <SmartImage
            src={drama.backdrop || drama.poster}
            alt={drama.titleAr}
            fallbackTitle={drama.titleAr}
            priority
            aspectClass="h-full w-full"
            className="h-full w-full object-cover object-[center_20%] opacity-45 blur-[2px]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0f] via-[#0b0b0f]/80 to-[#0b0b0f]/60" />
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
            <div className="w-40 shrink-0 overflow-hidden rounded-2xl shadow-2xl shadow-black/70 ring-1 ring-white/15 sm:w-52 md:w-60">
              <SmartImage
                src={drama.poster}
                alt={drama.titleAr}
                fallbackTitle={drama.titleAr}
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
                  {drama.rating}/100
                </span>
                <span className="rounded-md bg-white/10 px-2.5 py-1 text-white/90">
                  {drama.year}
                </span>
                <span className="rounded-md bg-white/10 px-2.5 py-1 text-white/90">
                  {drama.totalEpisodes} حلقة
                </span>
                <span className="rounded-md bg-white/10 px-2.5 py-1 text-white/90">
                  {drama.platform}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1 text-white/80">
                  <Eye className="h-3.5 w-3.5" />
                  {drama.viewsCount.toLocaleString('ar-EG')}
                </span>
              </div>

              <h1 className="text-3xl font-black text-white sm:text-4xl lg:text-5xl">
                {drama.titleAr}
              </h1>
              <p className="mt-1 text-sm font-semibold text-[#a3a3b5] sm:text-base">
                {drama.titleEn}
                {drama.originalTitle ? ` · ${drama.originalTitle}` : ''}
              </p>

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

              <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[#d4d4e0] sm:text-base">
                {drama.synopsis}
              </p>

              {/* Action Buttons */}
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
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
                  className={`inline-flex items-center gap-2 rounded-full border px-4 py-3 text-xs font-bold transition ${
                    userState.liked
                      ? 'border-[#e50914]/60 bg-[#e50914]/20 text-white'
                      : 'border-white/15 bg-white/8 text-white hover:bg-white/15'
                  }`}
                >
                  <Heart
                    className={`h-4 w-4 ${userState.liked ? 'fill-[#e50914] text-[#e50914]' : ''}`}
                  />
                  <span className="tabular-nums">{drama.likesCount.toLocaleString('ar-EG')}</span>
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

      <div className="mx-auto max-w-[1360px] space-y-10 px-4 sm:px-6 lg:px-10">
        {/* Video Player Section */}
        {showPlayer && activeEpisode && (
          <section ref={playerSectionRef} className="relative z-30 scroll-mt-24 pt-2">
            <VideoPlayer
              drama={drama}
              episode={activeEpisode}
              onSelectEpisode={(ep) => setSelectedEpId(ep.id)}
              onClose={() => setShowPlayer(false)}
            />
          </section>
        )}

        {/* Library Status & 1-100 Rating Control */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="rounded-2xl border border-white/8 bg-[#15151d] p-5 lg:col-span-6">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-white">
              <Bookmark className="h-4 w-4 text-[#e50914]" />
              حالة المتابعة في مكتبتي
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
                تقييمك الشخصي (1 إلى 100)
              </h2>
              <span className="rounded-full bg-[#f5b301]/15 px-3 py-0.5 text-sm font-black text-[#f5b301] tabular-nums">
                {ratingDraft}/100
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={1}
                max={100}
                value={ratingDraft}
                onChange={(e) => setRatingDraft(Number.parseInt(e.target.value, 10))}
                className="sino-range gold-range flex-1"
                aria-label="تقييم المسلسل من 1 إلى 100"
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

        {/* Episodes Grid / List */}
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
              لم تُضَف حلقات بعد. يمكنك إضافتها من صفحة الإعدادات وإدارة المحتوى.
            </p>
          ) : episodeView === 'grid' ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {drama.episodes.map((ep) => {
                const isActive = showPlayer && activeEpisode?.id === ep.id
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
                const isActive = showPlayer && activeEpisode?.id === ep.id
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
                      <span className="hidden sm:inline">{isWatched ? 'تمت المشاهدة' : 'تحديد كمُشاهدة'}</span>
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Cast Section */}
        {drama.cast.length > 0 && (
          <section className="rounded-3xl border border-white/8 bg-[#15151d] p-5 sm:p-6">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-extrabold text-white">
              <Users className="h-5 w-5 text-[#f5b301]" />
              طاقم العمل
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {drama.cast.map((member) => {
                const subLabel =
                  member.nameEn && member.nameEn !== member.nameAr
                    ? member.role
                      ? `${member.nameEn} · ${member.role}`
                      : member.nameEn
                    : member.role || ''
                return (
                  <div
                    key={`${member.nameAr}-${member.nameEn}-${member.role ?? ''}`}
                    className="flex items-center gap-3 rounded-2xl border border-white/6 bg-[#0b0b0f]/75 p-3"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#e50914] to-[#7a0a12] text-sm font-black uppercase text-white">
                      {(member.nameAr || member.nameEn).slice(0, 1)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">
                        {member.nameAr || member.nameEn}
                      </p>
                      {subLabel && (
                        <p className="truncate text-[11px] text-[#a3a3b5]" dir="auto">
                          {subLabel}
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* Comments & User Notes */}
        <section className="rounded-3xl border border-white/8 bg-[#15151d] p-5 sm:p-6">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-extrabold text-white">
            <MessageSquare className="h-5 w-5 text-[#e50914]" />
            التعليقات والملاحظات ({dramaComments.length})
          </h2>
          <form onSubmit={handleSubmitComment} className="mb-6 flex flex-col gap-3 sm:flex-row">
            <textarea
              rows={2}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="اكتب رأيك أو ملاحظتك حول هذا المسلسل..."
              className="flex-1 rounded-2xl border border-white/10 bg-[#0b0b0f] p-3 text-sm text-white placeholder:text-[#6b6b80] focus:border-[#e50914] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!commentText.trim()}
              className="inline-flex h-fit items-center justify-center gap-2 rounded-2xl bg-[#e50914] px-6 py-3 text-sm font-extrabold text-white transition hover:bg-[#ff1f2b] disabled:opacity-40 sm:self-end"
            >
              <Send className="h-4 w-4" />
              <span>نشر</span>
            </button>
          </form>

          {dramaComments.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#6b6b80]">
              كن أول من يضيف تعليقاً أو ملاحظة لهذا المسلسل!
            </p>
          ) : (
            <div className="space-y-3">
              {dramaComments.map((c) => (
                <div
                  key={c.id}
                  className="rounded-2xl border border-white/6 bg-[#0b0b0f]/75 p-4"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-white">{c.author}</span>
                      {c.rating && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#f5b301]/15 px-2 py-0.5 text-[10px] font-bold text-[#f5b301]">
                          <Star className="h-2.5 w-2.5 fill-[#f5b301]" />
                          {c.rating}/100
                        </span>
                      )}
                      <span className="text-[10px] text-[#6b6b80]">
                        {new Date(c.createdAt).toLocaleDateString('ar-EG')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteComment(c.id)}
                      className="rounded-lg p-1 text-[#6b6b80] hover:bg-white/10 hover:text-rose-400"
                      aria-label="حذف التعليق"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-sm leading-relaxed text-[#d4d4e0]">{c.text}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Similar Dramas */}
      {relatedDramas.length > 0 && (
        <div className="mx-auto mt-6 max-w-[1440px]">
          <DramaCarousel title="مسلسلات مشابهة قد تعجبك" dramas={relatedDramas} />
        </div>
      )}
    </main>
  )
}
