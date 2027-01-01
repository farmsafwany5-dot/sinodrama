import { cacheDb } from './storage'

export interface TmdbSearchResult {
  id: number
  name: string
  originalName: string
  year: number
  poster: string
  backdrop: string
  overview: string
  rating: number
}

interface TmdbCacheEntry {
  timestamp: number
  data: TmdbSearchResult[]
}

const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7 // 7 days
const TMDB_IMG_POSTER = 'https://image.tmdb.org/t/p/w500'
const TMDB_IMG_BACKDROP = 'https://image.tmdb.org/t/p/w1280'

export async function searchTmdbSeries(
  query: string,
  apiKey: string,
): Promise<{ results: TmdbSearchResult[]; fromCache: boolean }> {
  const cleanKey = apiKey.trim()
  const cleanQuery = query.trim()
  if (!cleanKey) {
    throw new Error('يرجى إدخال مفتاح TMDB API أولاً من صفحة الإعدادات.')
  }
  if (!cleanQuery) {
    return { results: [], fromCache: false }
  }

  const cacheKey = `tmdb_search_${cleanQuery.toLowerCase()}`
  const cached = await cacheDb.get<TmdbCacheEntry>(cacheKey)
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return { results: cached.data, fromCache: true }
  }

  const url = `https://api.themoviedb.org/3/search/tv?api_key=${encodeURIComponent(cleanKey)}&query=${encodeURIComponent(cleanQuery)}&language=ar-SA`
  const res = await fetch(url)
  if (!res.ok) {
    if (res.status === 401) {
      throw new Error('مفتاح TMDB API غير صالح. تحقق منه وأعد المحاولة.')
    }
    throw new Error(`فشل الاتصال بـ TMDB (رمز ${res.status})`)
  }

  const json = (await res.json()) as {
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

  const results: TmdbSearchResult[] = (json.results ?? []).slice(0, 8).map((item) => ({
    id: item.id,
    name: item.name || item.original_name || cleanQuery,
    originalName: item.original_name || item.name || '',
    year: item.first_air_date ? Number.parseInt(item.first_air_date.slice(0, 4), 10) || 2025 : 2025,
    poster: item.poster_path ? `${TMDB_IMG_POSTER}${item.poster_path}` : '',
    backdrop: item.backdrop_path ? `${TMDB_IMG_BACKDROP}${item.backdrop_path}` : '',
    overview: item.overview || '',
    rating: Math.round((item.vote_average || 0) * 10),
  }))

  await cacheDb.set<TmdbCacheEntry>(cacheKey, { timestamp: Date.now(), data: results })
  return { results, fromCache: false }
}
