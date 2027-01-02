import { useState } from 'react'
import {
  AlertCircle,
  Captions,
  CheckCircle2,
  FolderOpen,
  HardDrive,
  Layers,
  Link2,
  Loader2,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { ActorAvatar } from '../common/ActorAvatar'
import { useApp } from '../../context/AppContext'
import { formatFileSize, localSubtitleDb, localVideoDb } from '../../services/storage'
import { decodeSubtitleBuffer, parseSubtitles } from '../../services/subtitleUtils'
import { fetchTmdbSeriesDetails, searchTmdbSeries } from '../../services/tmdb'
import type { TmdbSearchResult, TmdbSeriesDetails } from '../../services/tmdb'
import { GENRE_OPTIONS, PLATFORM_OPTIONS } from '../../types'
import type { CastMember, Drama, DramaStatus, Episode, VideoSourceType } from '../../types'

interface DramaFormModalProps {
  initialDrama?: Drama | null
  onClose: () => void
  onSave: (drama: Drama) => void
}

function detectVideoSourceType(url: string, fallback: VideoSourceType = 'mp4'): VideoSourceType {
  const lower = url.trim().toLowerCase()
  if (!lower) return fallback
  if (lower.includes('.m3u8')) return 'hls'
  if (
    lower.includes('youtube.com/') ||
    lower.includes('youtube-nocookie.com/') ||
    lower.includes('youtu.be/')
  ) {
    return 'youtube'
  }
  if (lower.includes('.webm')) return 'webm'
  if (lower.includes('.mp4')) return 'mp4'
  return fallback
}

interface ParsedBulkLinks {
  urls: string[]
  ignoredCount: number
}

function parseBulkLinksText(raw: string): ParsedBulkLinks {
  const lines = raw.split(/\r?\n/)
  const urls: string[] = []
  let ignoredCount = 0

  for (const originalLine of lines) {
    const trimmed = originalLine.trim()
    if (!trimmed) continue

    // Strip leading numbering prefixes like "1. ", "1- ", "01) ", "الحلقة 1: ", "Ep 2 - ", "#3 "
    const cleaned = trimmed
      .replace(/^(?:(?:الحلقة|حلقة|ep\.?|episode|#)\s*)?\d+\s*[.):\-–—|]*\s*/iu, '')
      .trim()

    // Extract full http(s) URL if present (tolerates trailing notes/commas)
    const urlMatch = cleaned.match(/https?:\/\/[^\s,;"'<>]+/i)
    if (urlMatch?.[0]) {
      urls.push(urlMatch[0].replace(/[),;]+$/, ''))
      continue
    }

    // Handle bare YouTube URLs without scheme (e.g. youtu.be/xxx or www.youtube.com/watch?v=xxx)
    const bareYtMatch = cleaned.match(
      /^(?:www\.|m\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\/[^\s,;"'<>]+/i,
    )
    if (bareYtMatch?.[0]) {
      urls.push(`https://${bareYtMatch[0].replace(/[),;]+$/, '')}`)
      continue
    }

    ignoredCount++
  }

  return { urls, ignoredCount }
}

function createEmptyEpisode(
  num: number,
  dramaId: string,
  titlePrefix = 'الحلقة',
  durationMinutes = 45,
): Episode {
  const id = `${dramaId}-ep-${num}-${Math.random().toString(36).slice(2, 6)}`
  return {
    id,
    number: num,
    titleAr: `${titlePrefix} ${num}`,
    durationMinutes,
    servers: [
      {
        id: `${id}-s1`,
        name: 'السيرفر الرئيسي',
        url: '',
        type: 'mp4',
        quality: 'HD',
      },
    ],
    subtitles: [],
  }
}

export function DramaFormModal({ initialDrama, onClose, onSave }: DramaFormModalProps) {
  const { settings, notify, confirm } = useApp()
  const isEditing = Boolean(initialDrama)
  const [tempId] = useState(() => initialDrama?.id || `drama-${Date.now()}`)

  const [titleAr, setTitleAr] = useState(initialDrama?.titleAr ?? '')
  const [titleEn, setTitleEn] = useState(initialDrama?.titleEn ?? '')
  const [originalTitle, setOriginalTitle] = useState(initialDrama?.originalTitle ?? '')
  const [year, setYear] = useState(initialDrama?.year ?? 2026)
  const [totalEpisodes, setTotalEpisodes] = useState(initialDrama?.totalEpisodes ?? 24)
  const [status, setStatus] = useState<DramaStatus>(initialDrama?.status ?? 'ongoing')
  const [platform, setPlatform] = useState(initialDrama?.platform ?? 'iQIYI')
  const [rating, setRating] = useState(
    initialDrama ? Math.round((initialDrama.rating > 10 ? initialDrama.rating / 10 : initialDrama.rating) * 10) / 10 : 8.8,
  )
  const [introStartSeconds, setIntroStartSeconds] = useState(initialDrama?.introStartSeconds ?? 0)
  const [introEndSeconds, setIntroEndSeconds] = useState(initialDrama?.introEndSeconds ?? 90)
  const [poster, setPoster] = useState(initialDrama?.poster ?? '/images/blue-moon.jpg')
  const [backdrop, setBackdrop] = useState(initialDrama?.backdrop ?? '/images/blue-moon.jpg')
  const [synopsis, setSynopsis] = useState(initialDrama?.synopsis ?? '')
  const [genres, setGenres] = useState<string[]>(initialDrama?.genres ?? ['رومانسي'])
  const [castList, setCastList] = useState<CastMember[]>(() =>
    (initialDrama?.cast ?? []).map((c) => ({ ...c })),
  )
  const [featured, setFeatured] = useState(Boolean(initialDrama?.featured))
  const [isShortDrama, setIsShortDrama] = useState(Boolean(initialDrama?.isShortDrama))
  const [episodes, setEpisodes] = useState<Episode[]>(
    initialDrama?.episodes.length ? initialDrama.episodes : [createEmptyEpisode(1, tempId)],
  )

  const addCastMember = () => {
    setCastList((prev) => [...prev, { nameAr: '', nameEn: '', role: '', profileUrl: '' }])
  }

  const updateCastMember = (index: number, patch: Partial<CastMember>) => {
    if (typeof patch.profileUrl === 'string' && patch.profileUrl.trim().toLowerCase().startsWith('data:')) {
      notify('error', 'يرجى استخدام رابط صورة مباشر (URL) وليس صورة Base64 لتجنب امتلاء التخزين.')
      return
    }
    setCastList((prev) => prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)))
  }

  const removeCastMember = (index: number) => {
    setCastList((prev) => prev.filter((_, idx) => idx !== index))
  }

  // TMDB autofill
  const [tmdbQuery, setTmdbQuery] = useState('')
  const [tmdbLoading, setTmdbLoading] = useState(false)
  const [tmdbApplyingId, setTmdbApplyingId] = useState<number | null>(null)
  const [tmdbResults, setTmdbResults] = useState<TmdbSearchResult[]>([])
  const [tmdbNotice, setTmdbNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)

  // Bulk episode generator, bulk link paste & local video picker state
  const [bulkTab, setBulkTab] = useState<'generate' | 'paste'>('generate')
  const [bulkCount, setBulkCount] = useState<number>(initialDrama?.totalEpisodes || 25)
  const [bulkPrefix, setBulkPrefix] = useState('الحلقة')
  const [bulkDuration, setBulkDuration] = useState(45)
  const [bulkNotice, setBulkNotice] = useState<string | null>(null)
  const [bulkLinksText, setBulkLinksText] = useState('')
  const [bulkStartNumber, setBulkStartNumber] = useState<number>(() => {
    const existing = initialDrama?.episodes ?? []
    const withUrls = existing.filter((ep) => ep.servers.some((s) => s.url.trim().length > 0))
    return withUrls.length > 0 ? Math.max(...withUrls.map((e) => e.number)) + 1 : 1
  })
  const [bulkOverwriteExisting, setBulkOverwriteExisting] = useState(false)
  const [bulkLinksNotice, setBulkLinksNotice] = useState<string | null>(null)
  const [uploadingServerId, setUploadingServerId] = useState<string | null>(null)
  const [localFileSizes, setLocalFileSizes] = useState<Record<string, string>>({})

  const parsedBulkLinks = parseBulkLinksText(bulkLinksText)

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
    setBulkCount(details.totalEpisodes)
    setStatus(details.status)
    if (details.genres.length > 0) setGenres(details.genres)
    if (details.platform) setPlatform(details.platform)
    if (details.poster) setPoster(details.poster)
    if (details.backdrop) setBackdrop(details.backdrop)
    if (details.synopsis) setSynopsis(details.synopsis)
    if (details.rating > 0) {
      setRating(Math.round((details.rating > 10 ? details.rating / 10 : details.rating) * 10) / 10)
    }
    if (details.cast.length > 0) {
      setCastList(details.cast.map((c) => ({ ...c })))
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

  const handleGenerateEpisodes = async (replaceAll = false) => {
    const count = Math.min(200, Math.max(1, Number(bulkCount) || 1))
    const prefix = bulkPrefix.trim() || 'الحلقة'
    const dur = Math.max(1, Number(bulkDuration) || 45)

    if (replaceAll && episodes.length > 0) {
      const ok = await confirm({
        title: 'استبدال جميع الحلقات؟',
        message: `سيتم استبدال جميع الحلقات الحالية وإنشاء ${count} حلقة جديدة من 1 إلى ${count}.`,
        confirmLabel: 'استبدال الكل',
        tone: 'warning',
      })
      if (!ok) return
      const fresh = Array.from({ length: count }, (_, idx) =>
        createEmptyEpisode(idx + 1, tempId, prefix, dur),
      )
      setEpisodes(fresh)
      setTotalEpisodes(count)
      setBulkNotice(`تم إنشاء ${count} حلقة جديدة (1 إلى ${count}) جاهزة للروابط أو ملفات الجهاز.`)
      notify('success', `تم توليد ${count} حلقة جديدة`)
      return
    }

    setEpisodes((prev) => {
      const byNumber = new Map<number, Episode>()
      for (const ep of prev) {
        // Ensure every existing episode has at least one editable server row
        const normalizedEp =
          ep.servers.length > 0
            ? ep
            : {
                ...ep,
                servers: [
                  {
                    id: `${ep.id}-s1`,
                    name: 'السيرفر الرئيسي',
                    url: '',
                    type: 'mp4' as VideoSourceType,
                    quality: 'HD',
                  },
                ],
              }
        byNumber.set(ep.number, normalizedEp)
      }

      let added = 0
      for (let num = 1; num <= count; num++) {
        if (!byNumber.has(num)) {
          byNumber.set(num, createEmptyEpisode(num, tempId, prefix, dur))
          added++
        }
      }

      const sorted = Array.from(byNumber.values()).sort((a, b) => a.number - b.number)
      setBulkNotice(
        added > 0
          ? `تم توليد ${added} حلقة جديدة (الإجمالي الآن: ${sorted.length} حلقة) مع الاحتفاظ بجميع الروابط الموجودة مسبقاً.`
          : `جميع الحلقات من 1 إلى ${count} موجودة بالفعل.`,
      )
      notify('success', added > 0 ? `تم توليد ${added} حلقة جديدة` : `الحلقات 1–${count} جاهزة بالفعل`)
      return sorted
    })
    setTotalEpisodes((prev) => Math.max(prev, count))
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
          servers: ep.servers.map((s, si) => {
            if (si !== srvIdx) return s
            const nextPatch = { ...patch }
            if (patch.url !== undefined && !localVideoDb.isLocalVideoUrl(patch.url)) {
              nextPatch.type = detectVideoSourceType(patch.url, s.type)
            }
            return { ...s, ...nextPatch }
          }),
        }
      }),
    )
  }

  const handlePickLocalVideo = async (epIdx: number, srvIdx: number, file: File) => {
    const targetSrv = episodes[epIdx]?.servers[srvIdx]
    if (!targetSrv) return
    setUploadingServerId(targetSrv.id)
    try {
      // Clean up previous local video stored for this server slot if replacing
      if (localVideoDb.isLocalVideoUrl(targetSrv.url)) {
        await localVideoDb.remove(targetSrv.url)
      }
      const { url } = await localVideoDb.save(file)
      const videoType: VideoSourceType = file.name.toLowerCase().endsWith('.webm') ? 'webm' : 'mp4'
      const cleanName = file.name.length > 26 ? `${file.name.slice(0, 23)}...` : file.name
      setLocalFileSizes((prev) => ({ ...prev, [url]: formatFileSize(file.size) }))
      setEpisodes((prev) =>
        prev.map((ep, i) => {
          if (i !== epIdx) return ep
          return {
            ...ep,
            servers: ep.servers.map((s, si) =>
              si === srvIdx
                ? {
                    ...s,
                    name: `ملف محلي: ${cleanName}`,
                    url,
                    type: videoType,
                    quality: 'محلي',
                  }
                : s,
            ),
          }
        }),
      )
      notify('success', `تم إرفاق «${file.name}» للحلقة ${episodes[epIdx].number}`)
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر حفظ ملف الفيديو محلياً')
    } finally {
      setUploadingServerId(null)
    }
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
    const srv = episodes[epIdx]?.servers[srvIdx]
    if (srv && localVideoDb.isLocalVideoUrl(srv.url)) {
      void localVideoDb.remove(srv.url)
    }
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
    const prevUrl = episodes[epIdx]?.subtitles?.[0]?.url
    if (prevUrl && localSubtitleDb.isLocalSubtitleUrl(prevUrl) && prevUrl !== url) {
      void localSubtitleDb.remove(prevUrl)
    }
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

  const handlePickLocalSubtitle = async (epIdx: number, file: File) => {
    const targetEp = episodes[epIdx]
    if (!targetEp) return
    try {
      const buffer = await file.arrayBuffer()
      const decoded = decodeSubtitleBuffer(buffer)
      const cues = parseSubtitles(decoded)
      if (cues.length === 0) {
        notify('error', 'ملف الترجمة لا يحتوي على أسطر صالحة (.srt أو .vtt)')
        return
      }
      const prevUrl = targetEp.subtitles?.[0]?.url
      if (prevUrl && localSubtitleDb.isLocalSubtitleUrl(prevUrl)) {
        await localSubtitleDb.remove(prevUrl)
      }
      const format: 'srt' | 'vtt' = file.name.toLowerCase().endsWith('.srt') ? 'srt' : 'vtt'
      const { url } = await localSubtitleDb.save(file.name, format, decoded, cues.length)
      const shortName = file.name.length > 26 ? `${file.name.slice(0, 23)}...` : file.name
      setEpisodes((prev) =>
        prev.map((ep, i) =>
          i === epIdx
            ? {
                ...ep,
                subtitles: [
                  {
                    id: `${ep.id}-sub-local`,
                    label: `${shortName} (${cues.length} سطر)`,
                    lang: 'ar',
                    url,
                    format,
                    isDefault: true,
                  },
                ],
              }
            : ep,
        ),
      )
      notify('success', `تم إرفاق الترجمة العربية «${file.name}» (${cues.length} سطر)`)
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر قراءة أو حفظ ملف الترجمة')
    }
  }

  const buildDramaPayload = (epList: Episode[]): Drama => {
    const parsedCast: CastMember[] = castList
      .map((member) => {
        const cleanEn = (member.nameEn || '').trim()
        const cleanAr = (member.nameAr || '').trim()
        const cleanRole = (member.role || '').trim()
        const rawUrl = (member.profileUrl || '').trim()
        const safeUrl = rawUrl && !rawUrl.toLowerCase().startsWith('data:') ? rawUrl : ''
        const primaryName = cleanEn || cleanAr
        if (!primaryName) return null
        return {
          nameAr: cleanAr || primaryName,
          nameEn: cleanEn || primaryName,
          ...(cleanRole ? { role: cleanRole } : {}),
          ...(safeUrl ? { profileUrl: safeUrl } : {}),
        }
      })
      .filter((item): item is CastMember => item !== null)

    return {
      id: tempId,
      titleAr: titleAr.trim(),
      titleEn: titleEn.trim(),
      originalTitle: originalTitle.trim() || undefined,
      year: Number(year) || 2026,
      totalEpisodes: Math.max(Number(totalEpisodes) || 0, epList.length),
      status,
      platform,
      rating: Math.min(10, Math.max(0, Math.round((Number(rating) || 8.5) * 10) / 10)),
      likesCount: initialDrama?.likesCount ?? 0,
      viewsCount: initialDrama?.viewsCount ?? 0,
      poster: poster.trim() || '/images/blue-moon.jpg',
      backdrop: backdrop.trim() || poster.trim() || '/images/blue-moon.jpg',
      synopsis: synopsis.trim() || 'لا توجد قصة مضافة بعد.',
      genres: genres.length > 0 ? genres : ['رومانسي'],
      cast: parsedCast,
      featured,
      isShortDrama,
      introStartSeconds: Math.max(0, Number(introStartSeconds) || 0),
      introEndSeconds: Math.max(0, Number(introEndSeconds) || 0),
      episodes: epList.map((ep, idx) => ({
        ...ep,
        number: Number(ep.number) || idx + 1,
        servers: ep.servers.filter((s) => s.url.trim().length > 0),
      })),
      createdAt: initialDrama?.createdAt ?? new Date().toISOString(),
    }
  }

  const handleAddBulkLinks = () => {
    const { urls, ignoredCount } = parseBulkLinksText(bulkLinksText)
    if (urls.length === 0) {
      notify('error', 'لم يُعثر على روابط صالحة. الصق رابطاً واحداً في كل سطر.')
      return
    }

    const startNum = Math.max(1, Number.parseInt(String(bulkStartNumber), 10) || 1)
    const prefix = bulkPrefix.trim() || 'الحلقة'
    const dur = Math.max(1, Number(bulkDuration) || 45)

    const byNumber = new Map<number, Episode>()
    for (const ep of episodes) {
      byNumber.set(ep.number, ep)
    }

    let addedCount = 0
    let updatedCount = 0
    let skippedExistingCount = 0

    urls.forEach((url, idx) => {
      const epNum = startNum + idx
      const sourceType = detectVideoSourceType(url, 'youtube')
      const serverName = sourceType === 'youtube' ? 'YouTube' : sourceType === 'hls' ? 'HLS' : 'السيرفر الرئيسي'
      const existing = byNumber.get(epNum)

      if (!existing) {
        const epId = `${tempId}-ep-${epNum}-${Math.random().toString(36).slice(2, 6)}`
        byNumber.set(epNum, {
          id: epId,
          number: epNum,
          titleAr: `${prefix} ${epNum}`,
          durationMinutes: dur,
          servers: [
            {
              id: `${epId}-s1`,
              name: serverName,
              url,
              type: sourceType,
              quality: 'HD',
            },
          ],
          subtitles: [],
        })
        addedCount++
        return
      }

      const hasValidServerUrl = existing.servers.some((s) => s.url.trim().length > 0)
      if (!hasValidServerUrl) {
        const firstServer = existing.servers[0]
        byNumber.set(epNum, {
          ...existing,
          servers: [
            {
              id: firstServer?.id || `${existing.id}-s1`,
              name: serverName,
              url,
              type: sourceType,
              quality: firstServer?.quality || 'HD',
            },
            ...existing.servers.slice(1),
          ],
        })
        addedCount++
      } else if (bulkOverwriteExisting) {
        const firstServer = existing.servers[0]
        byNumber.set(epNum, {
          ...existing,
          servers: [
            {
              id: firstServer?.id || `${existing.id}-s1`,
              name: serverName,
              url,
              type: sourceType,
              quality: firstServer?.quality || 'HD',
            },
            ...existing.servers.slice(1),
          ],
        })
        updatedCount++
      } else {
        skippedExistingCount++
      }
    })

    const sorted = Array.from(byNumber.values()).sort((a, b) => a.number - b.number)
    setEpisodes(sorted)
    setTotalEpisodes((prev) => Math.max(prev, sorted.length, startNum + urls.length - 1))
    setBulkLinksText('')
    setBulkStartNumber(startNum + urls.length)

    const totalApplied = addedCount + updatedCount
    const ignoredNote = ignoredCount > 0 ? ` · تم تجاهل ${ignoredCount} سطر بدون رابط` : ''
    const skippedNote =
      skippedExistingCount > 0 ? ` · تم الإبقاء على ${skippedExistingCount} حلقة موجودة` : ''

    if (initialDrama && titleAr.trim() && titleEn.trim() && totalApplied > 0) {
      onSave(buildDramaPayload(sorted))
      setBulkLinksNotice(
        `تمت إضافة وحفظ ${totalApplied} حلقة بنجاح (من ${startNum} إلى ${startNum + urls.length - 1})${ignoredNote}${skippedNote}.`,
      )
      notify('success', `تمت إضافة وحفظ ${totalApplied} حلقة بنجاح`)
    } else if (totalApplied > 0) {
      setBulkLinksNotice(
        `تمت إضافة ${totalApplied} حلقة (من ${startNum} إلى ${startNum + urls.length - 1})${ignoredNote}${skippedNote}. اضغط «حفظ الكل» لحفظ المسلسل.`,
      )
      notify('success', `تمت إضافة ${totalApplied} حلقة بنجاح`)
    } else {
      setBulkLinksNotice(
        `لم تتغير الحلقات لأن الأرقام من ${startNum} إلى ${startNum + urls.length - 1} تحتوي على روابط مسبقاً. فعّل خيار استبدال الروابط أو غيّر رقم البداية.`,
      )
      notify('info', 'جميع الأرقام المحددة تحتوي على روابط مسبقاً')
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!titleAr.trim() || !titleEn.trim()) {
      notify('error', 'يرجى إدخال اسم المسلسل بالعربية والإنجليزية')
      return
    }
    onSave(buildDramaPayload(episodes))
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
              <span className="font-bold text-[#d4d4e0]">العنوان بالعربية * (يُعرض رئيسياً في البطاقات)</span>
              <input
                type="text"
                required
                value={titleAr}
                onChange={(e) => setTitleAr(e.target.value)}
                placeholder="مثال: الحب الخفي"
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
              <span className="font-bold text-[#d4d4e0]">التقييم (0 - 10)</span>
              <input
                type="number"
                min={0}
                max={10}
                step={0.1}
                value={rating}
                onChange={(e) => setRating(Number.parseFloat(e.target.value) || 0)}
                className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-white focus:border-[#e50914] focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-bold text-[#d4d4e0]">بداية المقدمة (بالثواني)</span>
              <input
                type="number"
                min={0}
                value={introStartSeconds}
                onChange={(e) => setIntroStartSeconds(Number.parseInt(e.target.value, 10) || 0)}
                className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-white focus:border-[#e50914] focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-bold text-[#d4d4e0]">نهاية المقدمة (بالثواني — الافتراضي 90)</span>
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
          <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#0b0b0f]/55 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#f5b301]" />
                <span className="font-bold text-[#d4d4e0]">
                  الممثلون وفريق العمل ({castList.length})
                </span>
              </div>
              <button
                type="button"
                onClick={addCastMember}
                className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-white/20"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>إضافة ممثل</span>
              </button>
            </div>
            <p className="text-[11px] text-[#8f8fa3]">
              تُجلب الأسماء اللاتينية والصور تلقائياً من TMDB، ويمكنك تعديل أو إضافة رابط صورة مباشر (URL فقط بدون Base64).
            </p>

            {castList.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/12 py-5 text-center text-[11px] text-[#8f8fa3]">
                لا يوجد ممثلون مضافون حالياً. اجلب البيانات من TMDB أو اضغط «إضافة ممثل».
              </div>
            ) : (
              <div className="max-h-80 space-y-2.5 overflow-y-auto pl-1">
                {castList.map((member, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col gap-2.5 rounded-xl border border-white/8 bg-[#15151d] p-2.5 sm:flex-row sm:items-start"
                  >
                    <div className="flex items-center justify-between gap-2 sm:flex-col sm:pt-1">
                      <ActorAvatar
                        src={member.profileUrl}
                        name={member.nameEn || member.nameAr || '?'}
                        className="h-11 w-11 border border-white/15"
                        textClassName="text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => removeCastMember(idx)}
                        aria-label="حذف الممثل"
                        className="rounded-lg bg-red-500/12 p-1.5 text-red-400 transition hover:bg-red-500/25"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        dir="ltr"
                        value={member.nameEn}
                        onChange={(e) => updateCastMember(idx, { nameEn: e.target.value })}
                        placeholder="الاسم اللاتيني (مثال: Zhao Lusi)"
                        className="w-full rounded-lg border border-white/10 bg-[#0b0b0f] px-2.5 py-2 text-[11px] text-white placeholder:text-[#6b6b80] focus:border-[#e50914] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={member.nameAr}
                        onChange={(e) => updateCastMember(idx, { nameAr: e.target.value })}
                        placeholder="الاسم بالعربية (اختياري)"
                        className="w-full rounded-lg border border-white/10 bg-[#0b0b0f] px-2.5 py-2 text-[11px] text-white placeholder:text-[#6b6b80] focus:border-[#e50914] focus:outline-none"
                      />
                      <input
                        type="text"
                        dir="auto"
                        value={member.role ?? ''}
                        onChange={(e) => updateCastMember(idx, { role: e.target.value })}
                        placeholder="الدور / الشخصية (مثال: Sang Zhi)"
                        className="w-full rounded-lg border border-white/10 bg-[#0b0b0f] px-2.5 py-2 text-[11px] text-white placeholder:text-[#6b6b80] focus:border-[#e50914] focus:outline-none"
                      />
                      <input
                        type="url"
                        dir="ltr"
                        value={member.profileUrl ?? ''}
                        onChange={(e) => updateCastMember(idx, { profileUrl: e.target.value })}
                        placeholder="https://image.tmdb.org/t/p/w185/..."
                        className="w-full rounded-lg border border-white/10 bg-[#0b0b0f] px-2.5 py-2 text-[11px] text-white placeholder:text-[#6b6b80] focus:border-[#f5b301] focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Episodes & Multi-Servers */}
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-white">
                الحلقات والسيرفرات ({episodes.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBulkTab('paste')}
                  className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    bulkTab === 'paste'
                      ? 'bg-[#f5b301] text-[#0b0b0f] shadow-md shadow-[#f5b301]/25'
                      : 'border border-[#f5b301]/35 bg-[#f5b301]/12 text-[#f5b301] hover:bg-[#f5b301]/25'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>إضافة جماعية للروابط</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEpisodes((prev) => [
                      ...prev,
                      createEmptyEpisode(
                        prev.length > 0 ? Math.max(...prev.map((e) => e.number)) + 1 : 1,
                        tempId,
                        bulkPrefix.trim() || 'الحلقة',
                        Number(bulkDuration) || 45,
                      ),
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>إضافة حلقة</span>
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-md shadow-emerald-900/40 transition hover:bg-emerald-500"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>حفظ الكل</span>
                </button>
              </div>
            </div>

            {/* Bulk Tools: Tabbed Generator & Bulk URL Importer */}
            <div className="rounded-2xl border border-sky-500/25 bg-sky-500/6 p-3.5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl border border-white/10 bg-[#0b0b0f]/75 p-1">
                  <button
                    type="button"
                    onClick={() => setBulkTab('generate')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-extrabold transition ${
                      bulkTab === 'generate'
                        ? 'bg-sky-500 text-[#0b0b0f]'
                        : 'text-[#a3a3b5] hover:text-white'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>توليد حلقات تلقائياً</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkTab('paste')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-extrabold transition ${
                      bulkTab === 'paste'
                        ? 'bg-[#f5b301] text-[#0b0b0f]'
                        : 'text-[#a3a3b5] hover:text-white'
                    }`}
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>إضافة جماعية للروابط</span>
                  </button>
                </div>

                {bulkTab === 'generate' && episodes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleGenerateEpisodes(true)}
                    className="text-[11px] font-bold text-rose-300 transition hover:text-rose-200 hover:underline"
                  >
                    استبدال الكل وتوليد من جديد
                  </button>
                )}
              </div>

              {bulkTab === 'generate' ? (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-12 sm:items-end">
                    <label className="space-y-1 text-[11px] sm:col-span-3">
                      <span className="font-bold text-[#d4d4e0]">عدد الحلقات</span>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={bulkCount}
                        onChange={(e) =>
                          setBulkCount(Math.min(200, Math.max(1, Number.parseInt(e.target.value, 10) || 1)))
                        }
                        className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2 text-xs font-bold text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>

                    <label className="space-y-1 text-[11px] sm:col-span-3">
                      <span className="font-bold text-[#d4d4e0]">المدة (دقيقة)</span>
                      <input
                        type="number"
                        min={1}
                        max={300}
                        value={bulkDuration}
                        onChange={(e) => setBulkDuration(Math.max(1, Number.parseInt(e.target.value, 10) || 45))}
                        className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2 text-xs font-bold text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>

                    <label className="col-span-2 space-y-1 text-[11px] sm:col-span-3">
                      <span className="font-bold text-[#d4d4e0]">بادئة العنوان</span>
                      <input
                        type="text"
                        value={bulkPrefix}
                        onChange={(e) => setBulkPrefix(e.target.value)}
                        placeholder="الحلقة"
                        className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => handleGenerateEpisodes(false)}
                      className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-3 py-2 text-xs font-extrabold text-[#0b0b0f] transition hover:bg-sky-400 sm:col-span-3"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>توليد (1–{bulkCount})</span>
                    </button>
                  </div>

                  <p className="mt-2 text-[10px] leading-relaxed text-[#a3a3b5]">
                    يُنشئ الحلقات الناقصة من 1 إلى {bulkCount} دون حذف روابطك السابقة. يمكنك لصق رابط الفيديو أو اختيار ملف مباشر من جهازك لكل حلقة (تُحفظ الملفات المحلية في ذاكرة هذا الجهاز فقط).
                  </p>

                  {bulkNotice && (
                    <div className="mt-2 flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-bold text-emerald-200">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span>{bulkNotice}</span>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-12 sm:items-end">
                    <label className="space-y-1 text-[11px] sm:col-span-4">
                      <span className="font-bold text-[#d4d4e0]">بداية ترقيم الحلقات</span>
                      <input
                        type="number"
                        min={1}
                        max={2000}
                        value={bulkStartNumber}
                        onChange={(e) =>
                          setBulkStartNumber(Math.max(1, Number.parseInt(e.target.value, 10) || 1))
                        }
                        className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2 text-xs font-bold text-white focus:border-[#f5b301] focus:outline-none"
                      />
                    </label>

                    <label className="space-y-1 text-[11px] sm:col-span-4">
                      <span className="font-bold text-[#d4d4e0]">المدة (دقيقة)</span>
                      <input
                        type="number"
                        min={1}
                        max={300}
                        value={bulkDuration}
                        onChange={(e) => setBulkDuration(Math.max(1, Number.parseInt(e.target.value, 10) || 45))}
                        className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2 text-xs font-bold text-white focus:border-[#f5b301] focus:outline-none"
                      />
                    </label>

                    <label className="col-span-2 space-y-1 text-[11px] sm:col-span-4">
                      <span className="font-bold text-[#d4d4e0]">بادئة العنوان</span>
                      <input
                        type="text"
                        value={bulkPrefix}
                        onChange={(e) => setBulkPrefix(e.target.value)}
                        placeholder="الحلقة"
                        className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2 text-xs text-white focus:border-[#f5b301] focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-[#d4d4e0]">
                        الصق روابط YouTube أو الفيديو (رابط واحد في كل سطر)
                      </span>
                      {bulkLinksText.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            setBulkLinksText('')
                            setBulkLinksNotice(null)
                          }}
                          className="text-[10px] font-bold text-rose-300 hover:underline"
                        >
                          مسح النص
                        </button>
                      )}
                    </div>
                    <textarea
                      dir="ltr"
                      rows={6}
                      value={bulkLinksText}
                      onChange={(e) => setBulkLinksText(e.target.value)}
                      placeholder={'1. https://youtu.be/VIDEO_ID_1\n2- https://www.youtube.com/watch?v=VIDEO_ID_2\nhttps://www.youtube.com/watch?v=VIDEO_ID_3'}
                      className="w-full resize-y rounded-xl border border-white/12 bg-[#0b0b0f] p-3 text-left font-mono text-xs leading-relaxed text-white placeholder:text-[#6b6b80] focus:border-[#f5b301] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <label className="flex cursor-pointer items-center gap-2 text-[#d4d4e0]">
                      <input
                        type="checkbox"
                        checked={bulkOverwriteExisting}
                        onChange={(e) => setBulkOverwriteExisting(e.target.checked)}
                        className="h-4 w-4 accent-[#f5b301]"
                      />
                      <span>استبدال الروابط إن كانت الحلقة موجودة بنفس الرقم</span>
                    </label>

                    {parsedBulkLinks.urls.length > 0 && (
                      <span className="rounded-full bg-[#f5b301]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#f5b301]">
                        تم التعرف على {parsedBulkLinks.urls.length} رابط (
                        {bulkStartNumber}–{bulkStartNumber + parsedBulkLinks.urls.length - 1})
                        {parsedBulkLinks.ignoredCount > 0 &&
                          ` · تجاهل ${parsedBulkLinks.ignoredCount}`}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAddBulkLinks}
                      disabled={parsedBulkLinks.urls.length === 0}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#f5b301] px-4 py-2.5 text-xs font-extrabold text-[#0b0b0f] shadow-md shadow-[#f5b301]/20 transition hover:bg-[#ffcf4a] disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
                    >
                      <Plus className="h-4 w-4" />
                      <span>
                        إضافة جميع الحلقات
                        {parsedBulkLinks.urls.length > 0 ? ` (${parsedBulkLinks.urls.length})` : ''}
                      </span>
                    </button>
                  </div>

                  <p className="text-[10px] leading-relaxed text-[#a3a3b5]">
                    يتم تنظيف الأرقام والمسافات تلقائياً مثل <code>1. </code> أو <code>1- </code> وتحويل كل سطر إلى حلقة مرقمة بالترتيب. عند تعديل مسلسل موجود تُحفظ الحلقات فوراً في التطبيق وFirestore.
                  </p>

                  {bulkLinksNotice && (
                    <div className="flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-bold text-emerald-200">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span>{bulkLinksNotice}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Compact Editable Episode List */}
            <div className="space-y-2.5">
              {episodes.map((ep, epIdx) => (
                <div
                  key={ep.id}
                  className="space-y-2 rounded-2xl border border-white/10 bg-[#0b0b0f]/75 p-3"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      value={ep.number}
                      onChange={(e) =>
                        updateEpisodeField(epIdx, {
                          number: Number.parseInt(e.target.value, 10) || 1,
                        })
                      }
                      aria-label="رقم الحلقة"
                      className="w-14 shrink-0 rounded-lg border border-white/12 bg-[#15151d] px-2 py-1.5 text-center text-xs font-black text-[#f5b301]"
                    />
                    <input
                      type="text"
                      value={ep.titleAr}
                      onChange={(e) => updateEpisodeField(epIdx, { titleAr: e.target.value })}
                      placeholder="عنوان الحلقة"
                      className="flex-1 rounded-lg border border-white/12 bg-[#15151d] px-3 py-1.5 text-xs font-bold text-white"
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

                  {/* Servers: quick URL paste + local video file picker */}
                  <div className="space-y-1.5">
                    {ep.servers.map((srv, srvIdx) => {
                      const isLocal = localVideoDb.isLocalVideoUrl(srv.url)
                      const isUploading = uploadingServerId === srv.id
                      const fileInputId = `video-file-${srv.id}`
                      return (
                        <div key={srv.id} className="space-y-1">
                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-12">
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
                              <option value="mp4">MP4</option>
                              <option value="hls">HLS (.m3u8)</option>
                              <option value="webm">WebM</option>
                              <option value="youtube">YouTube</option>
                              <option value="iframe">Iframe</option>
                            </select>

                            {isLocal ? (
                              <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 sm:col-span-4">
                                <span className="flex items-center gap-1.5 truncate">
                                  <HardDrive className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                  <span className="truncate">
                                    فيديو محلي {localFileSizes[srv.url] ? `(${localFileSizes[srv.url]})` : 'محفوظ'}
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void localVideoDb.remove(srv.url)
                                    updateServerField(epIdx, srvIdx, {
                                      url: '',
                                      name: 'السيرفر الرئيسي',
                                    })
                                  }}
                                  className="shrink-0 text-[10px] text-rose-300 hover:underline"
                                >
                                  إزالة
                                </button>
                              </div>
                            ) : (
                              <input
                                type="text"
                                dir="ltr"
                                value={srv.url}
                                onChange={(e) =>
                                  updateServerField(epIdx, srvIdx, { url: e.target.value })
                                }
                                placeholder="الصق رابط MP4 / m3u8 / YouTube..."
                                className="rounded-lg border border-white/10 bg-[#15151d] px-2.5 py-1.5 text-left text-[11px] text-white placeholder:text-right placeholder:text-[#6b6b80] sm:col-span-4"
                              />
                            )}

                            <div className="flex items-center gap-1 sm:col-span-3">
                              <label
                                htmlFor={fileInputId}
                                className={`flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-white/12 bg-white/6 px-2 py-1.5 text-[10px] font-bold text-white transition hover:border-[#f5b301] hover:bg-white/12 ${
                                  isUploading ? 'pointer-events-none opacity-60' : ''
                                }`}
                                title="اختيار ملف فيديو من الجهاز"
                              >
                                {isUploading ? (
                                  <Loader2 className="h-3 w-3 animate-spin text-[#f5b301]" />
                                ) : (
                                  <FolderOpen className="h-3 w-3 text-[#f5b301]" />
                                )}
                                <span>{isUploading ? 'حفظ...' : 'ملف من الجهاز'}</span>
                                <input
                                  id={fileInputId}
                                  type="file"
                                  accept="video/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0]
                                    if (f) void handlePickLocalVideo(epIdx, srvIdx, f)
                                    e.target.value = ''
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => removeServerFromEpisode(epIdx, srvIdx)}
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/5 text-rose-400 hover:bg-rose-500/20"
                                aria-label="حذف السيرفر"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                    <button
                      type="button"
                      onClick={() => addServerToEpisode(epIdx)}
                      className="text-[11px] font-bold text-[#f5b301] hover:underline"
                    >
                      + إضافة سيرفر بديل للحلقة
                    </button>
                  </div>

                  {/* Arabic Subtitles: Direct URL OR Upload .srt / .vtt file */}
                  <div className="rounded-xl border border-white/8 bg-[#15151d]/60 p-2">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#d4d4e0]">
                        <Captions className="h-3.5 w-3.5 text-[#f5b301]" />
                        <span>الترجمة العربية (.srt أو .vtt)</span>
                      </span>
                      <label
                        htmlFor={`sub-file-${ep.id}`}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#f5b301]/35 bg-[#f5b301]/12 px-2.5 py-1 text-[10px] font-bold text-[#f5b301] transition hover:bg-[#f5b301]/25"
                        title="رفع ملف ترجمة من الجهاز"
                      >
                        <Upload className="h-3 w-3" />
                        <span>رفع من الجهاز</span>
                        <input
                          id={`sub-file-${ep.id}`}
                          type="file"
                          accept=".srt,.vtt,text/vtt,application/x-subrip"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            if (f) void handlePickLocalSubtitle(epIdx, f)
                            e.target.value = ''
                          }}
                        />
                      </label>
                    </div>

                    {ep.subtitles?.[0]?.url && localSubtitleDb.isLocalSubtitleUrl(ep.subtitles[0].url) ? (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200">
                        <span className="flex items-center gap-1.5 truncate">
                          <HardDrive className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          <span className="truncate">{ep.subtitles[0].label}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => updateSubtitleUrl(epIdx, '')}
                          className="shrink-0 text-[10px] text-rose-300 hover:underline"
                        >
                          إزالة
                        </button>
                      </div>
                    ) : (
                      <input
                        type="text"
                        dir="ltr"
                        value={ep.subtitles?.[0]?.url ?? ''}
                        onChange={(e) => updateSubtitleUrl(epIdx, e.target.value)}
                        placeholder="أو الصق رابط ملف الترجمة المباشر (.srt أو .vtt)..."
                        className="w-full rounded-lg border border-white/10 bg-[#0b0b0f] px-2.5 py-1.5 text-left text-[11px] text-white placeholder:text-right placeholder:text-[#6b6b80]"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Submit footer */}
          <div className="sticky bottom-0 -mx-5 -mb-5 flex items-center justify-between gap-2 border-t border-white/12 bg-[#12121a]/95 px-5 py-3.5 backdrop-blur-md">
            <span className="text-[11px] font-bold text-[#a3a3b5]">
              إجمالي الحلقات: <strong className="text-white tabular-nums">{episodes.length}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-white/8 px-5 py-2.5 text-xs font-bold text-white hover:bg-white/15"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#e50914] px-6 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-[#e50914]/35 hover:bg-[#ff1f2b]"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{isEditing ? 'حفظ الكل' : 'إضافة وحفظ الكل'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
