import { useState } from 'react'
import { AlertCircle, CheckCircle2, Loader2, Plus, Search, Sparkles, Trash2, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { fetchTmdbSeriesDetails, searchTmdbSeries } from '../../services/tmdb'
import type { TmdbSearchResult, TmdbSeriesDetails } from '../../services/tmdb'
import { GENRE_OPTIONS, PLATFORM_OPTIONS } from '../../types'
import type { Drama, DramaStatus, Episode, VideoSourceType } from '../../types'

interface DramaFormModalProps {
  initialDrama?: Drama | null
  onClose: () => void
  onSave: (drama: Drama) => void
}

function createEmptyEpisode(num: number, dramaId: string): Episode {
  const id = `${dramaId}-ep-${Date.now()}-${num}`
  return {
    id,
    number: num,
    titleAr: `الحلقة ${num}`,
    durationMinutes: 45,
    servers: [
      {
        id: `${id}-s1`,
        name: 'سيرفر HLS رئيسي',
        url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
        type: 'hls',
        quality: 'متعددة',
      },
    ],
    subtitles: [
      {
        id: `${id}-sub1`,
        label: 'العربية (VTT)',
        lang: 'ar',
        url: '/subtitles/sample-ep1-ar.vtt',
        format: 'vtt',
        isDefault: true,
      },
    ],
  }
}

export function DramaFormModal({ initialDrama, onClose, onSave }: DramaFormModalProps) {
  const { settings, notify } = useApp()
  const isEditing = Boolean(initialDrama)
  const [tempId] = useState(() => initialDrama?.id || `drama-${Date.now()}`)

  const [titleAr, setTitleAr] = useState(initialDrama?.titleAr ?? '')
  const [titleEn, setTitleEn] = useState(initialDrama?.titleEn ?? '')
  const [originalTitle, setOriginalTitle] = useState(initialDrama?.originalTitle ?? '')
  const [year, setYear] = useState(initialDrama?.year ?? 2026)
  const [totalEpisodes, setTotalEpisodes] = useState(initialDrama?.totalEpisodes ?? 24)
  const [status, setStatus] = useState<DramaStatus>(initialDrama?.status ?? 'ongoing')
  const [platform, setPlatform] = useState(initialDrama?.platform ?? 'iQIYI')
  const [rating, setRating] = useState(initialDrama?.rating ?? 88)
  const [introEndSeconds, setIntroEndSeconds] = useState(initialDrama?.introEndSeconds ?? 20)
  const [poster, setPoster] = useState(initialDrama?.poster ?? '/images/blue-moon.jpg')
  const [backdrop, setBackdrop] = useState(initialDrama?.backdrop ?? '/images/blue-moon.jpg')
  const [synopsis, setSynopsis] = useState(initialDrama?.synopsis ?? '')
  const [genres, setGenres] = useState<string[]>(initialDrama?.genres ?? ['رومانسي'])
  const [castText, setCastText] = useState(
    initialDrama?.cast
      .map((c) => (c.role ? `${c.nameAr}|${c.nameEn}|${c.role}` : `${c.nameAr}|${c.nameEn}`))
      .join(', ') ?? '',
  )
  const [featured, setFeatured] = useState(Boolean(initialDrama?.featured))
  const [isShortDrama, setIsShortDrama] = useState(Boolean(initialDrama?.isShortDrama))
  const [episodes, setEpisodes] = useState<Episode[]>(
    initialDrama?.episodes.length ? initialDrama.episodes : [createEmptyEpisode(1, tempId)],
  )

  // TMDB autofill
  const [tmdbQuery, setTmdbQuery] = useState('')
  const [tmdbLoading, setTmdbLoading] = useState(false)
  const [tmdbApplyingId, setTmdbApplyingId] = useState<number | null>(null)
  const [tmdbResults, setTmdbResults] = useState<TmdbSearchResult[]>([])
  const [tmdbNotice, setTmdbNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)

  const toggleGenre = (genre: string) => {
    setGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre],
    )
  }

  const applyTmdbDetails = (details: TmdbSeriesDetails, fromCache = false) => {
    setTitleAr(details.titleAr)
    setTitleEn(details.titleEn)
    setOriginalTitle(details.originalTitle)
    setYear(details.year)
    setTotalEpisodes(details.totalEpisodes)
    setStatus(details.status)
    if (details.genres.length > 0) setGenres(details.genres)
    if (details.platform) setPlatform(details.platform)
    if (details.poster) setPoster(details.poster)
    if (details.backdrop) setBackdrop(details.backdrop)
    if (details.synopsis) setSynopsis(details.synopsis)
    if (details.rating > 0) setRating(details.rating)
    if (details.cast.length > 0) {
      setCastText(
        details.cast
          .map((c) => (c.role ? `${c.nameAr}|${c.nameEn}|${c.role}` : `${c.nameAr}|${c.nameEn}`))
          .join(', '),
      )
    }
    setTmdbResults([])

    const langNote =
      details.synopsisLang === 'ar'
        ? 'بالعربية'
        : details.synopsisLang === 'en'
          ? 'مع وصف إنجليزي لعدم توفر وصف عربي'
          : 'بدون وصف متاح'
    const cacheNote = fromCache ? ' (من الذاكرة المؤقتة)' : ''
    const msg = `تم جلب «${details.titleAr}» بنجاح — ${details.totalEpisodes} حلقة، ${details.year}، ${langNote}${cacheNote}.`
    setTmdbNotice({ type: 'success', text: msg })
    notify('success', `تمت تعبئة بيانات «${details.titleAr}» تلقائياً`)
  }

  const handleTmdbSearch = async () => {
    const q = tmdbQuery.trim()
    if (!q) {
      setTmdbNotice({
        type: 'info',
        text: 'اكتب اسم المسلسل (مثل Hidden Love) أو رقم TMDB (مثل 210733).',
      })
      return
    }
    if (!settings.tmdbApiKey.trim()) {
      setTmdbNotice({
        type: 'error',
        text: 'لا يوجد مفتاح TMDB محفوظ. أضف المفتاح واختبر الاتصال من صفحة الإعدادات أولاً.',
      })
      return
    }

    setTmdbLoading(true)
    setTmdbNotice(null)
    setTmdbResults([])
    try {
      // Direct TMDB ID lookup (e.g., 210733)
      if (/^\d+$/.test(q)) {
        const { details, fromCache } = await fetchTmdbSeriesDetails(q, settings.tmdbApiKey)
        applyTmdbDetails(details, fromCache)
        return
      }

      const { results, fromCache } = await searchTmdbSeries(q, settings.tmdbApiKey)
      setTmdbResults(results)
      if (results.length === 0) {
        setTmdbNotice({ type: 'info', text: 'لم يتم العثور على نتائج مطابقة في TMDB.' })
      } else {
        setTmdbNotice({
          type: 'info',
          text: `تم العثور على ${results.length} نتيجة${fromCache ? ' (من الذاكرة المؤقتة)' : ''}. اضغط على المسلسل المطلوب لجلب جميع التفاصيل.`,
        })
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'فشل الجلب من TMDB'
      setTmdbNotice({ type: 'error', text: msg })
      notify('error', msg)
    } finally {
      setTmdbLoading(false)
    }
  }

  const handleSelectTmdbResult = async (item: TmdbSearchResult) => {
    setTmdbApplyingId(item.id)
    setTmdbNotice(null)
    try {
      const { details, fromCache } = await fetchTmdbSeriesDetails(item.id, settings.tmdbApiKey)
      applyTmdbDetails(details, fromCache)
    } catch (err) {
      // Fallback to search item fields if details request fails
      setTitleAr(item.name)
      setTitleEn(item.englishName || item.originalName)
      setOriginalTitle(item.originalName)
      setYear(item.year)
      if (item.poster) setPoster(item.poster)
      if (item.backdrop) setBackdrop(item.backdrop)
      if (item.overview) setSynopsis(item.overview)
      if (item.rating > 0) setRating(item.rating)
      setTmdbResults([])
      setTmdbNotice({
        type: 'info',
        text: err instanceof Error
          ? `تمت تعبئة البيانات الأساسية (${err.message}).`
          : 'تمت تعبئة البيانات الأساسية من نتائج البحث.',
      })
    } finally {
      setTmdbApplyingId(null)
    }
  }

  const updateEpisodeField = (idx: number, patch: Partial<Episode>) => {
    setEpisodes((prev) => prev.map((ep, i) => (i === idx ? { ...ep, ...patch } : ep)))
  }

  const updateServerField = (
    epIdx: number,
    srvIdx: number,
    patch: { name?: string; url?: string; type?: VideoSourceType },
  ) => {
    setEpisodes((prev) =>
      prev.map((ep, i) => {
        if (i !== epIdx) return ep
        return {
          ...ep,
          servers: ep.servers.map((s, si) => (si === srvIdx ? { ...s, ...patch } : s)),
        }
      }),
    )
  }

  const addServerToEpisode = (epIdx: number) => {
    setEpisodes((prev) =>
      prev.map((ep, i) => {
        if (i !== epIdx) return ep
        return {
          ...ep,
          servers: [
            ...ep.servers,
            {
              id: `${ep.id}-s-${Date.now()}`,
              name: `سيرفر ${ep.servers.length + 1}`,
              url: '',
              type: 'mp4',
              quality: '720p',
            },
          ],
        }
      }),
    )
  }

  const removeServerFromEpisode = (epIdx: number, srvIdx: number) => {
    setEpisodes((prev) =>
      prev.map((ep, i) => {
        if (i !== epIdx) return ep
        return {
          ...ep,
          servers: ep.servers.filter((_, si) => si !== srvIdx),
        }
      }),
    )
  }

  const updateSubtitleUrl = (epIdx: number, url: string) => {
    const format: 'srt' | 'vtt' = url.toLowerCase().includes('.srt') ? 'srt' : 'vtt'
    setEpisodes((prev) =>
      prev.map((ep, i) => {
        if (i !== epIdx) return ep
        const subs = url.trim()
          ? [
              {
                id: `${ep.id}-sub-main`,
                label: `العربية (${format.toUpperCase()})`,
                lang: 'ar',
                url: url.trim(),
                format,
                isDefault: true,
              },
            ]
          : []
        return { ...ep, subtitles: subs }
      }),
    )
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!titleAr.trim() || !titleEn.trim()) {
      notify('error', 'يرجى إدخال اسم المسلسل بالعربية والإنجليزية')
      return
    }
    const parsedCast = castText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((entry) => {
        const [nameAr, nameEn, role] = entry.split('|').map((v) => v.trim())
        return {
          nameAr: nameAr || nameEn,
          nameEn: nameEn || nameAr,
          role: role || undefined,
        }
      })

    const saved: Drama = {
      id: tempId,
      titleAr: titleAr.trim(),
      titleEn: titleEn.trim(),
      originalTitle: originalTitle.trim() || undefined,
      year: Number(year) || 2026,
      totalEpisodes: Number(totalEpisodes) || episodes.length,
      status,
      platform,
      rating: Math.min(100, Math.max(0, Number(rating) || 85)),
      likesCount: initialDrama?.likesCount ?? 0,
      viewsCount: initialDrama?.viewsCount ?? 0,
      poster: poster.trim() || '/images/blue-moon.jpg',
      backdrop: backdrop.trim() || poster.trim() || '/images/blue-moon.jpg',
      synopsis: synopsis.trim() || 'لا توجد قصة مضافة بعد.',
      genres: genres.length > 0 ? genres : ['رومانسي'],
      cast: parsedCast,
      featured,
      isShortDrama,
      introEndSeconds: Math.max(0, Number(introEndSeconds) || 0),
      episodes: episodes.map((ep, idx) => ({
        ...ep,
        number: Number(ep.number) || idx + 1,
        servers: ep.servers.filter((s) => s.url.trim().length > 0),
      })),
      createdAt: initialDrama?.createdAt ?? new Date().toISOString(),
    }

    onSave(saved)
    onClose()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="drama-modal-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-6"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/12 bg-[#12121a] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/8 px-5 py-4">
          <h2 id="drama-modal-title" className="text-lg font-extrabold text-white">
            {isEditing ? 'تعديل المسلسل' : 'إضافة مسلسل جديد'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/8 p-2 text-[#a3a3b5] hover:bg-white/15 hover:text-white"
            aria-label="إغلاق النافذة"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* TMDB auto-fetch (supports name or numeric ID) */}
          <div className="rounded-2xl border border-[#f5b301]/30 bg-[#f5b301]/6 p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#f5b301]">
                <Sparkles className="h-3.5 w-3.5" />
                جلب من TMDB (بالاسم أو الرقم)
              </p>
              {!settings.tmdbApiKey.trim() && (
                <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                  أضف المفتاح من الإعدادات أولاً
                </span>
              )}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={tmdbQuery}
                onChange={(e) => setTmdbQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void handleTmdbSearch()
                  }
                }}
                placeholder="مثال: Hidden Love أو رقم TMDB مثل 210733"
                className="flex-1 rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-xs text-white placeholder:text-[#6b6b80] focus:border-[#f5b301] focus:outline-none"
              />
              <button
                type="button"
                disabled={tmdbLoading || tmdbApplyingId !== null}
                onClick={() => void handleTmdbSearch()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#f5b301] px-4 py-2.5 text-xs font-extrabold text-[#0b0b0f] transition hover:bg-[#ffcf4a] disabled:opacity-50"
              >
                {tmdbLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                <span>{tmdbLoading ? 'جارٍ الجلب...' : 'جلب من TMDB'}</span>
              </button>
            </div>

            {tmdbNotice && (
              <div
                role="status"
                className={`mt-2.5 flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] font-bold ${
                  tmdbNotice.type === 'success'
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                    : tmdbNotice.type === 'error'
                      ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                      : 'border-white/12 bg-white/6 text-[#d4d4e0]'
                }`}
              >
                {tmdbNotice.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : tmdbNotice.type === 'error' ? (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                ) : (
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f5b301]" />
                )}
                <span className="leading-relaxed">{tmdbNotice.text}</span>
              </div>
            )}

            {tmdbResults.length > 0 && (
              <div className="mt-3 grid max-h-56 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                {tmdbResults.map((res) => {
                  const isApplying = tmdbApplyingId === res.id
                  return (
                    <button
                      key={res.id}
                      type="button"
                      disabled={tmdbApplyingId !== null}
                      onClick={() => void handleSelectTmdbResult(res)}
                      className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#15151d] p-2 text-right transition hover:border-[#f5b301] disabled:opacity-60"
                    >
                      {res.poster ? (
                        <img
                          src={res.poster}
                          alt={res.name}
                          className="h-14 w-9 shrink-0 rounded object-cover"
                        />
                      ) : (
                        <div className="flex h-14 w-9 shrink-0 items-center justify-center rounded bg-white/8 text-[10px] text-[#6b6b80]">
                          TV
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-white">{res.name}</p>
                        <p className="truncate text-[10px] text-[#a3a3b5]">
                          {res.englishName || res.originalName} · {res.year}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[#f5b301]">
                          {isApplying ? 'جارٍ جلب التفاصيل الكاملة...' : `ID: ${res.id}`}
                        </p>
                      </div>
                      {isApplying && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#f5b301]" />}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Core info */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="font-bold text-[#d4d4e0]">الاسم بالعربية *</span>
              <input
                type="text"
                required
                value={titleAr}
                onChange={(e) => setTitleAr(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-white focus:border-[#e50914] focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-bold text-[#d4d4e0]">الاسم بالإنجليزية *</span>
              <input
                type="text"
                required
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-white focus:border-[#e50914] focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[#d4d4e0]">سنة الإصدار</span>
              <input
                type="number"
                value={year}
                onChange={(e) => setYear(Number.parseInt(e.target.value, 10) || 2025)}
                className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-white focus:border-[#e50914] focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-bold text-[#d4d4e0]">إجمالي الحلقات</span>
              <input
                type="number"
                min={1}
                value={totalEpisodes}
                onChange={(e) => setTotalEpisodes(Number.parseInt(e.target.value, 10) || 1)}
                className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-white focus:border-[#e50914] focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[#d4d4e0]">الحالة</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as DramaStatus)}
                className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-white focus:border-[#e50914] focus:outline-none"
              >
                <option value="ongoing">مستمر</option>
                <option value="completed">مكتمل</option>
                <option value="upcoming">قريباً</option>
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-bold text-[#d4d4e0]">المنصة / الشبكة</span>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-white focus:border-[#e50914] focus:outline-none"
              >
                {PLATFORM_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[#d4d4e0]">التقييم (0 - 100)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={rating}
                onChange={(e) => setRating(Number.parseInt(e.target.value, 10) || 0)}
                className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-white focus:border-[#e50914] focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-bold text-[#d4d4e0]">نهاية المقدمة (بالثواني — لتخطي المقدمة)</span>
              <input
                type="number"
                min={0}
                value={introEndSeconds}
                onChange={(e) => setIntroEndSeconds(Number.parseInt(e.target.value, 10) || 0)}
                className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-white focus:border-[#e50914] focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[#d4d4e0]">رابط البوستر</span>
              <input
                type="text"
                value={poster}
                onChange={(e) => setPoster(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-white focus:border-[#e50914] focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-bold text-[#d4d4e0]">رابط الغلاف العريض</span>
              <input
                type="text"
                value={backdrop}
                onChange={(e) => setBackdrop(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-white focus:border-[#e50914] focus:outline-none"
              />
            </label>
          </div>

          {/* Genres */}
          <div>
            <p className="mb-2 text-xs font-bold text-[#d4d4e0]">التصنيفات</p>
            <div className="flex flex-wrap gap-1.5">
              {GENRE_OPTIONS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => toggleGenre(g)}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                    genres.includes(g)
                      ? 'bg-[#e50914] text-white'
                      : 'bg-white/6 text-[#a3a3b5] hover:bg-white/12'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {/* Flags */}
          <div className="flex flex-wrap gap-6 text-xs font-bold text-[#d4d4e0]">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="h-4 w-4 accent-[#e50914]"
              />
              <span>إبراز في الواجهة الرئيسية (Hero Slider)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={isShortDrama}
                onChange={(e) => setIsShortDrama(e.target.checked)}
                className="h-4 w-4 accent-[#f5b301]"
              />
              <span>دراما قصيرة (Short Drama)</span>
            </label>
          </div>

          {/* Synopsis & Cast */}
          <label className="block space-y-1 text-xs">
            <span className="font-bold text-[#d4d4e0]">قصة المسلسل</span>
            <textarea
              rows={3}
              value={synopsis}
              onChange={(e) => setSynopsis(e.target.value)}
              className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-white focus:border-[#e50914] focus:outline-none"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-bold text-[#d4d4e0]">
              طاقم العمل (بصيغة: اسم عربي|English Name مفصولة بفاصلة)
            </span>
            <input
              type="text"
              value={castText}
              onChange={(e) => setCastText(e.target.value)}
              placeholder="مثال: شياو تشان|Xiao Zhan, باي لو|Bai Lu"
              className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-white focus:border-[#e50914] focus:outline-none"
            />
          </label>

          {/* Episodes & Multi-Servers */}
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white">
                الحلقات والسيرفرات ({episodes.length})
              </h3>
              <button
                type="button"
                onClick={() => setEpisodes((prev) => [...prev, createEmptyEpisode(prev.length + 1, tempId)])}
                className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-[#e50914]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>إضافة حلقة</span>
              </button>
            </div>

            {episodes.map((ep, epIdx) => (
              <div
                key={ep.id}
                className="space-y-2.5 rounded-2xl border border-white/10 bg-[#0b0b0f]/75 p-3.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    value={ep.number}
                    onChange={(e) =>
                      updateEpisodeField(epIdx, { number: Number.parseInt(e.target.value, 10) || 1 })
                    }
                    className="w-16 rounded-lg border border-white/12 bg-[#15151d] px-2 py-1.5 text-xs font-bold text-white"
                  />
                  <input
                    type="text"
                    value={ep.titleAr}
                    onChange={(e) => updateEpisodeField(epIdx, { titleAr: e.target.value })}
                    placeholder="عنوان الحلقة"
                    className="flex-1 rounded-lg border border-white/12 bg-[#15151d] px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setEpisodes((prev) => prev.filter((_, i) => i !== epIdx))}
                    className="rounded-lg bg-rose-500/15 p-1.5 text-rose-400 hover:bg-rose-500/30"
                    aria-label="حذف الحلقة"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Servers */}
                <div className="space-y-1.5">
                  {ep.servers.map((srv, srvIdx) => (
                    <div key={srv.id} className="grid grid-cols-1 gap-1.5 sm:grid-cols-12">
                      <input
                        type="text"
                        value={srv.name}
                        onChange={(e) =>
                          updateServerField(epIdx, srvIdx, { name: e.target.value })
                        }
                        placeholder="اسم السيرفر"
                        className="rounded-lg border border-white/10 bg-[#15151d] px-2.5 py-1.5 text-[11px] text-white sm:col-span-3"
                      />
                      <select
                        value={srv.type}
                        onChange={(e) =>
                          updateServerField(epIdx, srvIdx, {
                            type: e.target.value as VideoSourceType,
                          })
                        }
                        className="rounded-lg border border-white/10 bg-[#15151d] px-2 py-1.5 text-[11px] text-white sm:col-span-2"
                      >
                        <option value="hls">HLS (.m3u8)</option>
                        <option value="mp4">MP4</option>
                        <option value="webm">WebM</option>
                        <option value="youtube">YouTube</option>
                        <option value="iframe">Iframe</option>
                      </select>
                      <input
                        type="text"
                        value={srv.url}
                        onChange={(e) =>
                          updateServerField(epIdx, srvIdx, { url: e.target.value })
                        }
                        placeholder="رابط الفيديو أو البث..."
                        className="rounded-lg border border-white/10 bg-[#15151d] px-2.5 py-1.5 text-[11px] text-white sm:col-span-6"
                      />
                      <button
                        type="button"
                        onClick={() => removeServerFromEpisode(epIdx, srvIdx)}
                        className="flex items-center justify-center rounded-lg bg-white/5 px-2 py-1.5 text-rose-400 hover:bg-rose-500/20 sm:col-span-1"
                        aria-label="حذف السيرفر"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => addServerToEpisode(epIdx)}
                    className="text-[11px] font-bold text-[#f5b301] hover:underline"
                  >
                    + إضافة سيرفر بديل للحلقة
                  </button>
                </div>

                {/* Subtitle URL */}
                <input
                  type="text"
                  value={ep.subtitles?.[0]?.url ?? ''}
                  onChange={(e) => updateSubtitleUrl(epIdx, e.target.value)}
                  placeholder="رابط ملف الترجمة العربية (.vtt أو .srt) — اختياري"
                  className="w-full rounded-lg border border-white/10 bg-[#15151d] px-2.5 py-1.5 text-[11px] text-white placeholder:text-[#6b6b80]"
                />
              </div>
            ))}
          </div>

          {/* Submit footer */}
          <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-white/8 px-5 py-2.5 text-xs font-bold text-white hover:bg-white/15"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#e50914] px-6 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-[#e50914]/35 hover:bg-[#ff1f2b]"
            >
              {isEditing ? 'حفظ التعديلات' : 'إضافة المسلسل'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
