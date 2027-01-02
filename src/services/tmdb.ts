import type { CastMember, DramaStatus } from '../types'
import { PLATFORM_OPTIONS } from '../types'
import { cacheDb } from './storage'

export type TmdbKeyType = 'empty' | 'v3' | 'v4'

export interface TmdbSearchResult {
  id: number
  name: string
  englishName: string
  originalName: string
  year: number
  poster: string
  backdrop: string
  overview: string
  rating: number
}

export interface TmdbSeriesDetails {
  id: number
  titleAr: string
  titleEn: string
  originalTitle: string
  year: number
  totalEpisodes: number
  status: DramaStatus
  genres: string[]
  platform: string | null
  poster: string
  backdrop: string
  synopsis: string
  synopsisLang: 'ar' | 'en' | 'none'
  rating: number
  cast: CastMember[]
}

export interface TmdbConnectionTestResult {
  ok: boolean
  keyType: TmdbKeyType
  message: string
}

interface TmdbCacheEntry<T> {
  timestamp: number
  data: T
}

const TMDB_API_BASE = 'https://api.themoviedb.org/3'
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7 // 7 days
const TMDB_IMG_POSTER = 'https://image.tmdb.org/t/p/w500'
const TMDB_IMG_BACKDROP = 'https://image.tmdb.org/t/p/w1280'

const GENRE_ID_MAP: Record<number, string> = {
  10749: 'رومانسي', // Romance
  10759: 'أكشن', // Action & Adventure
  16: 'فانتازيا (Xianxia)', // Animation
  35: 'كوميديا', // Comedy
  80: 'غموض', // Crime
  99: 'تاريخي', // Documentary
  18: 'معاصر', // Drama (refined below if historical/fantasy)
  10751: 'معاصر', // Family
  9648: 'غموض', // Mystery
  10765: 'فانتازيا (Xianxia)', // Sci-Fi & Fantasy
  10768: 'تاريخي', // War & Politics
  36: 'تاريخي', // History
}

const PLATFORM_MATCHERS: Array<{ match: string; label: (typeof PLATFORM_OPTIONS)[number] }> = [
  { match: 'iqiyi', label: 'iQIYI' },
  { match: 'youku', label: 'Youku' },
  { match: 'wetv', label: 'WeTV' },
  { match: 'tencent', label: 'WeTV' },
  { match: 'mango', label: 'MangoTV' },
  { match: 'hunantv', label: 'MangoTV' },
  { match: 'netflix', label: 'Netflix' },
  { match: 'douyin', label: 'Douyin' },
]

/**
 * Normalize raw user input (trim whitespace, strip accidental "Bearer " prefix or quotes)
 */
export function normalizeTmdbKey(rawKey: string): string {
  return rawKey
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/^Bearer\s+/i, '')
    .trim()
}

/**
 * Automatically detect TMDB API credential type:
 * - v4 Read Access Token: JWT format (starts with eyJ or contains 2 dots / length > 60)
 * - v3 API Key: short alphanumeric string (usually 32 hex chars)
 */
export function detectTmdbKeyType(rawKey: string): TmdbKeyType {
  const clean = normalizeTmdbKey(rawKey)
  if (!clean) return 'empty'
  if (clean.startsWith('eyJ') || clean.split('.').length === 3 || clean.length > 60) {
    return 'v4'
  }
  return 'v3'
}

function mapStatus(rawStatus?: string): DramaStatus {
  const s = (rawStatus || '').toLowerCase()
  if (s === 'ended' || s === 'canceled') return 'completed'
  if (s === 'planned' || s === 'in production' || s === 'pilot') return 'upcoming'
  return 'ongoing'
}

function mapPlatform(networks?: Array<{ name?: string }>): string | null {
  if (!networks || networks.length === 0) return null
  for (const net of networks) {
    const lower = (net.name || '').toLowerCase()
    for (const entry of PLATFORM_MATCHERS) {
      if (lower.includes(entry.match)) return entry.label
    }
  }
  return null
}

function mapGenres(
  genres?: Array<{ id: number; name?: string }>,
  overviewHint = '',
): string[] {
  const set = new Set<string>()
  const hint = overviewHint.toLowerCase()

  for (const g of genres ?? []) {
    const mapped = GENRE_ID_MAP[g.id]
    if (mapped) set.add(mapped)
    const lower = (g.name || '').toLowerCase()
    if (lower.includes('romance') || lower.includes('رومان')) set.add('رومانسي')
    if (lower.includes('comedy') || lower.includes('كوميد')) set.add('كوميديا')
    if (lower.includes('mystery') || lower.includes('غموض') || lower.includes('crime')) set.add('غموض')
    if (lower.includes('fantasy') || lower.includes('خيال') || lower.includes('فانتازيا')) {
      set.add('فانتازيا (Xianxia)')
    }
    if (lower.includes('history') || lower.includes('war') || lower.includes('تاريخ')) {
      set.add('تاريخي')
    }
    if (lower.includes('action') || lower.includes('أكشن') || lower.includes('مغامرة')) {
      set.add('أكشن')
    }
  }

  // Helpful C-Drama keyword refinements
  if (/wuxia|martial|sword|sect|swordsman|فنون قتالية|سيف/.test(hint)) {
    set.add('فنون قتالية (Wuxia)')
  }
  if (/xianxia|immortal|cultivat|celestial|demon|خلود|سماوي/.test(hint)) {
    set.add('فانتازيا (Xianxia)')
  }
  if (/emperor|empress|palace|dynasty|imperial|إمبراطور|قصر/.test(hint)) {
    set.add('قصور ملكية')
    set.add('تاريخي')
  }
  if (/love|romance|crush|girlfriend|boyfriend|marry|حب|رومانسي|زواج/.test(hint)) {
    set.add('رومانسي')
  }

  // Drop generic 'معاصر' if it's clearly historical/fantasy
  if ((set.has('تاريخي') || set.has('فانتازيا (Xianxia)') || set.has('فنون قتالية (Wuxia)')) && set.size > 1) {
    set.delete('معاصر')
  }

  return set.size > 0 ? Array.from(set).slice(0, 4) : ['رومانسي']
}

async function tmdbFetch<T>(
  path: string,
  rawKey: string,
  params: Record<string, string> = {},
): Promise<T> {
  const cleanKey = normalizeTmdbKey(rawKey)
  const keyType = detectTmdbKeyType(cleanKey)
  if (keyType === 'empty') {
    throw new Error('يرجى إدخال مفتاح TMDB API أولاً من صفحة الإعدادات.')
  }

  const qs = new URLSearchParams(params)
  const headers: Record<string, string> = {
    Accept: 'application/json',
  }

  if (keyType === 'v4') {
    headers.Authorization = `Bearer ${cleanKey}`
  } else {
    qs.set('api_key', cleanKey)
  }

  const queryString = qs.toString()
  const url = `${TMDB_API_BASE}${path}${queryString ? `?${queryString}` : ''}`

  let res: Response
  try {
    res = await fetch(url, { method: 'GET', headers })
  } catch {
    throw new Error('تعذر الاتصال بخادم TMDB. تحقق من اتصالك بالإنترنت أو إعدادات الشبكة.')
  }

  if (!res.ok) {
    let apiMessage = ''
    try {
      const errJson = (await res.json()) as { status_message?: string }
      apiMessage = errJson.status_message || ''
    } catch {
      // ignore non-JSON body
    }

    if (res.status === 401) {
      throw new Error(
        `المفتاح غير صحيح أو منتهي الصلاحية (401). تم التعرف عليه كـ ${
          keyType === 'v4' ? 'Read Access Token (v4)' : 'API Key (v3)'
        }.`,
      )
    }
    if (res.status === 404) {
      throw new Error('لم يتم العثور على هذا المسلسل في قاعدة بيانات TMDB (404).')
    }
    if (res.status === 429) {
      throw new Error('تم تجاوز حد الطلبات المؤقت من TMDB (429). انتظر ثوانٍ وحاول مجدداً.')
    }
    throw new Error(`فشل الاتصال بـ TMDB (رمز ${res.status})${apiMessage ? `: ${apiMessage}` : ''}`)
  }

  return (await res.json()) as T
}

/**
 * Test connection against TMDB /3/configuration endpoint (supports v3 API Key & v4 Bearer Token)
 */
export async function testTmdbConnection(rawKey: string): Promise<TmdbConnectionTestResult> {
  const cleanKey = normalizeTmdbKey(rawKey)
  const keyType = detectTmdbKeyType(cleanKey)
  if (keyType === 'empty') {
    return {
      ok: false,
      keyType: 'empty',
      message: 'يرجى لصق مفتاح API Key (v3) أو Read Access Token (v4) أولاً.',
    }
  }

  try {
    await tmdbFetch<{ images?: { base_url?: string } }>('/configuration', cleanKey)
    return {
      ok: true,
      keyType,
      message: `نجح الاتصال وتم الحفظ! (تم التعرف تلقائياً على ${
        keyType === 'v4' ? 'Read Access Token v4' : 'API Key v3'
      })`,
    }
  } catch (err) {
    return {
      ok: false,
      keyType,
      message: err instanceof Error ? err.message : 'فشل التحقق من مفتاح TMDB.',
    }
  }
}

interface RawTvSearchResponse {
  results?: Array<{
    id: number
    name?: string
    original_name?: string
    first_air_date?: string
    poster_path?: string | null
    backdrop_path?: string | null
    overview?: string
    vote_average?: number
  }>
}

interface RawTvDetailsResponse {
  id: number
  name?: string
  original_name?: string
  first_air_date?: string
  number_of_episodes?: number
  status?: string
  poster_path?: string | null
  backdrop_path?: string | null
  overview?: string
  vote_average?: number
  genres?: Array<{ id: number; name?: string }>
  networks?: Array<{ name?: string }>
  credits?: {
    cast?: Array<{
      name?: string
      original_name?: string
      character?: string
      profile_path?: string | null
    }>
  }
}

const TMDB_IMG_PROFILE = 'https://image.tmdb.org/t/p/w185'

/**
 * Fetch complete TV series details in Arabic with automatic English fallback for missing titles/overviews
 */
export async function fetchTmdbSeriesDetails(
  tmdbId: number | string,
  rawKey: string,
): Promise<{ details: TmdbSeriesDetails; fromCache: boolean }> {
  const cleanId = String(tmdbId).trim()
  if (!/^\d+$/.test(cleanId)) {
    throw new Error('رقم TMDB غير صالح. يجب أن يكون أرقاماً فقط مثل 210733.')
  }

  const cacheKey = `tmdb_tv_details_v4_${cleanId}`
  const cached = await cacheDb.get<TmdbCacheEntry<TmdbSeriesDetails>>(cacheKey)
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return { details: cached.data, fromCache: true }
  }

  const [arData, enData, creditsEn] = await Promise.all([
    tmdbFetch<RawTvDetailsResponse>(`/tv/${cleanId}`, rawKey, {
      language: 'ar-SA',
    }),
    tmdbFetch<RawTvDetailsResponse>(`/tv/${cleanId}`, rawKey, {
      language: 'en-US',
    }).catch(() => null),
    tmdbFetch<NonNullable<RawTvDetailsResponse['credits']>>(
      `/tv/${cleanId}/credits`,
      rawKey,
      { language: 'en-US' },
    ).catch(() => null),
  ])

  const arOverview = (arData.overview || '').trim()
  const enOverview = (enData?.overview || '').trim()
  const synopsis = arOverview || enOverview
  const synopsisLang: TmdbSeriesDetails['synopsisLang'] = arOverview
    ? 'ar'
    : enOverview
      ? 'en'
      : 'none'

  const titleEn = enData?.name || arData.original_name || arData.name || ''
  const rawArName = (arData.name || '').trim()
  const titleAr = /[\u0600-\u06ff]/.test(rawArName) ? rawArName : titleEn || rawArName
  const originalTitle = arData.original_name || titleEn

  const yearStr = (arData.first_air_date || enData?.first_air_date || '').slice(0, 4)
  const year = Number.parseInt(yearStr, 10) || new Date().getFullYear()

  const mergedGenres = [...(arData.genres ?? []), ...(enData?.genres ?? [])]
  const combinedHint = `${titleEn} ${arOverview} ${enOverview}`

  // Always fetch English credits (/tv/{id}/credits?language=en-US), use Latin actor.name & w185 profile_path
  const rawCast = creditsEn?.cast ?? []
  const cast: CastMember[] = rawCast
    .slice(0, 12)
    .map((actor) => {
      const latinName = (actor.name || '').trim() || (actor.original_name || '').trim()
      const englishRole = (actor.character || '').trim()
      const profilePath = actor.profile_path?.trim()
      return {
        nameAr: latinName,
        nameEn: latinName,
        role: englishRole || undefined,
        profileUrl: profilePath ? `${TMDB_IMG_PROFILE}${profilePath}` : undefined,
      }
    })
    .filter((c) => Boolean(c.nameEn))

  const posterPath = arData.poster_path || enData?.poster_path
  const backdropPath = arData.backdrop_path || enData?.backdrop_path || posterPath

  const details: TmdbSeriesDetails = {
    id: arData.id,
    titleAr,
    titleEn,
    originalTitle,
    year,
    totalEpisodes: arData.number_of_episodes || enData?.number_of_episodes || 1,
    status: mapStatus(arData.status || enData?.status),
    genres: mapGenres(mergedGenres, combinedHint),
    platform: mapPlatform(arData.networks ?? enData?.networks),
    poster: posterPath ? `${TMDB_IMG_POSTER}${posterPath}` : '',
    backdrop: backdropPath ? `${TMDB_IMG_BACKDROP}${backdropPath}` : '',
    synopsis,
    synopsisLang,
    rating: Math.round((arData.vote_average || enData?.vote_average || 0) * 10),
    cast,
  }

  await cacheDb.set<TmdbCacheEntry<TmdbSeriesDetails>>(cacheKey, {
    timestamp: Date.now(),
    data: details,
  })
  return { details, fromCache: false }
}

/**
 * Search TV series by name in Arabic (with English fallback when needed).
 * Supports both TMDB v3 API Key and v4 Read Access Token.
 */
export async function searchTmdbSeries(
  query: string,
  rawKey: string,
): Promise<{ results: TmdbSearchResult[]; fromCache: boolean }> {
  const cleanQuery = query.trim()
  if (!cleanQuery) return { results: [], fromCache: false }

  const cacheKey = `tmdb_search_v2_${cleanQuery.toLowerCase()}`
  const cached = await cacheDb.get<TmdbCacheEntry<TmdbSearchResult[]>>(cacheKey)
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return { results: cached.data, fromCache: true }
  }

  const [arRes, enRes] = await Promise.all([
    tmdbFetch<RawTvSearchResponse>('/search/tv', rawKey, {
      query: cleanQuery,
      language: 'ar-SA',
    }),
    tmdbFetch<RawTvSearchResponse>('/search/tv', rawKey, {
      query: cleanQuery,
      language: 'en-US',
    }).catch(() => ({ results: [] })),
  ])

  const enMap = new Map<number, NonNullable<RawTvSearchResponse['results']>[number]>()
  for (const item of enRes.results ?? []) {
    enMap.set(item.id, item)
  }

  const primaryList = (arRes.results && arRes.results.length > 0 ? arRes.results : enRes.results) ?? []

  const results: TmdbSearchResult[] = primaryList.slice(0, 8).map((item) => {
    const enItem = enMap.get(item.id)
    const posterPath = item.poster_path || enItem?.poster_path
    const backdropPath = item.backdrop_path || enItem?.backdrop_path || posterPath
    const yearStr = (item.first_air_date || enItem?.first_air_date || '').slice(0, 4)
    return {
      id: item.id,
      name: item.name || enItem?.name || item.original_name || cleanQuery,
      englishName: enItem?.name || item.original_name || item.name || '',
      originalName: item.original_name || enItem?.original_name || '',
      year: Number.parseInt(yearStr, 10) || new Date().getFullYear(),
      poster: posterPath ? `${TMDB_IMG_POSTER}${posterPath}` : '',
      backdrop: backdropPath ? `${TMDB_IMG_BACKDROP}${backdropPath}` : '',
      overview: (item.overview || enItem?.overview || '').trim(),
      rating: Math.round((item.vote_average || enItem?.vote_average || 0) * 10),
    }
  })

  await cacheDb.set<TmdbCacheEntry<TmdbSearchResult[]>>(cacheKey, {
    timestamp: Date.now(),
    data: results,
  })
  return { results, fromCache: false }
}

export interface TmdbPersonCreditItem {
  id: number
  title: string
  year: string
  poster: string
  rating: number
  character?: string
}

export interface TmdbPersonCredits {
  profileUrl?: string
  series: TmdbPersonCreditItem[]
  movies: TmdbPersonCreditItem[]
}

/**
 * Fetch an actor's TV series & movies filmography from TMDB (optional enrichment when API key is configured).
 */
export async function fetchTmdbPersonFilmography(
  personName: string,
  rawKey: string,
): Promise<TmdbPersonCredits | null> {
  const clean = personName.trim()
  if (!clean || !rawKey.trim()) return null

  const cacheKey = `tmdb_person_v1_${clean.toLowerCase()}`
  const cached = await cacheDb.get<TmdbCacheEntry<TmdbPersonCredits>>(cacheKey)
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data
  }

  try {
    const search = await tmdbFetch<{
      results?: Array<{ id: number; name?: string; profile_path?: string | null }>
    }>('/search/person', rawKey, { query: clean, language: 'en-US' })
    const top = search.results?.[0]
    if (!top) return null

    const credits = await tmdbFetch<{
      cast?: Array<{
        id: number
        media_type?: 'tv' | 'movie'
        title?: string
        name?: string
        release_date?: string
        first_air_date?: string
        poster_path?: string | null
        vote_average?: number
        character?: string
      }>
    }>(`/person/${top.id}/combined_credits`, rawKey, { language: 'en-US' })

    const rawCast = credits.cast ?? []
    const seenTv = new Set<number>()
    const seenMovie = new Set<number>()
    const series: TmdbPersonCreditItem[] = []
    const movies: TmdbPersonCreditItem[] = []

    for (const item of rawCast) {
      const title = (item.title || item.name || '').trim()
      if (!title) continue
      const year = (item.release_date || item.first_air_date || '').slice(0, 4)
      const entry: TmdbPersonCreditItem = {
        id: item.id,
        title,
        year,
        poster: item.poster_path ? `${TMDB_IMG_POSTER}${item.poster_path}` : '',
        rating: Math.round((item.vote_average || 0) * 10) / 10,
        character: item.character?.trim() || undefined,
      }
      if (item.media_type === 'movie') {
        if (!seenMovie.has(item.id)) {
          seenMovie.add(item.id)
          movies.push(entry)
        }
      } else if (item.media_type === 'tv') {
        if (!seenTv.has(item.id)) {
          seenTv.add(item.id)
          series.push(entry)
        }
      }
    }

    series.sort((a, b) => (b.year || '0').localeCompare(a.year || '0'))
    movies.sort((a, b) => (b.year || '0').localeCompare(a.year || '0'))

    const result: TmdbPersonCredits = {
      profileUrl: top.profile_path ? `${TMDB_IMG_POSTER}${top.profile_path}` : undefined,
      series: series.slice(0, 18),
      movies: movies.slice(0, 18),
    }

    await cacheDb.set<TmdbCacheEntry<TmdbPersonCredits>>(cacheKey, {
      timestamp: Date.now(),
      data: result,
    })
    return result
  } catch {
    return null
  }
}
