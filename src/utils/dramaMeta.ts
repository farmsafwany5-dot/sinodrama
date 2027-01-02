import { WEEK_DAYS } from '../types'
import type { Drama, DramaSeason } from '../types'
import { toTenScale } from './rating'

const SEASONS: DramaSeason[] = ['winter', 'spring', 'summer', 'fall']
const DEFAULT_SOURCES = ['رواية ويب', 'عمل أصلي', 'مانهوا', 'مقتبس من تاريخ']

function stableHash(str: string): number {
  let h = 0
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0
  }
  return h
}

export function getEpisodeDuration(drama: Drama): number {
  if (drama.episodeDurationMinutes && drama.episodeDurationMinutes > 0) {
    return drama.episodeDurationMinutes
  }
  if (drama.episodes.length > 0 && drama.episodes[0].durationMinutes > 0) {
    return drama.episodes[0].durationMinutes
  }
  return drama.isShortDrama ? 12 : 45
}

export function getSourceMaterial(drama: Drama): string {
  if (drama.sourceMaterial?.trim()) return drama.sourceMaterial.trim()
  return DEFAULT_SOURCES[stableHash(drama.id) % DEFAULT_SOURCES.length]
}

export function getDramaSeason(drama: Drama): DramaSeason {
  if (drama.season) return drama.season
  return SEASONS[stableHash(drama.id + drama.year) % SEASONS.length]
}

export function getReleaseDay(drama: Drama): string {
  if (drama.releaseDay?.trim()) return drama.releaseDay.trim()
  return WEEK_DAYS[stableHash(drama.id) % WEEK_DAYS.length]
}

export function getArabRating(drama: Drama): number {
  if (typeof drama.arabRating === 'number' && drama.arabRating > 0) {
    return toTenScale(drama.arabRating)
  }
  const base = toTenScale(drama.rating)
  const offset = ((stableHash(drama.id) % 7) - 3) * 0.1
  return Math.min(10, Math.max(5, Math.round((base + offset) * 10) / 10))
}

export function getRelatedDramas(drama: Drama, allDramas: Drama[]): Drama[] {
  const explicit = (drama.relatedIds ?? [])
    .map((id) => allDramas.find((d) => d.id === id))
    .filter((d): d is Drama => Boolean(d && d.id !== drama.id))

  const seen = new Set(explicit.map((d) => d.id))
  seen.add(drama.id)

  const similar = allDramas
    .filter((d) => !seen.has(d.id))
    .map((d) => {
      const sharedGenres = d.genres.filter((g) => drama.genres.includes(g)).length
      const samePlatform = d.platform === drama.platform ? 1 : 0
      return { drama: d, score: sharedGenres * 2 + samePlatform }
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || b.drama.rating - a.drama.rating)
    .map((item) => item.drama)

  return [...explicit, ...similar].slice(0, 8)
}

const ARABIC_CHAR_RE = /[\u0600-\u06ff]/
const CJK_CHAR_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/

const KNOWN_ARABIC_TITLES: Record<string, string> = {
  'fall in love': 'الوقوع في الحب',
  '一见倾心': 'الوقوع في الحب',
}

/**
 * Title display priority:
 * 1. Arabic title (titleAr containing Arabic letters, or non-CJK when titleEn is empty)
 * 2. Known Arabic title fallback when titleAr is missing or contains CJK only (keeps English as subtitle)
 * 3. English title (titleEn)
 * 4. Raw titleAr
 * 5. Original title
 */
export function getDisplayTitle(
  drama: Pick<Drama, 'titleAr' | 'titleEn' | 'originalTitle'>,
): string {
  const ar = (drama.titleAr || '').trim()
  const en = (drama.titleEn || '').trim()
  const orig = (drama.originalTitle || '').trim()

  if (ar && ARABIC_CHAR_RE.test(ar)) return ar
  if (ar && !CJK_CHAR_RE.test(ar)) return ar
  const knownFallback =
    KNOWN_ARABIC_TITLES[en.toLowerCase()] ||
    KNOWN_ARABIC_TITLES[orig] ||
    KNOWN_ARABIC_TITLES[ar]
  if (knownFallback) return knownFallback
  if (en && !CJK_CHAR_RE.test(en)) return en
  if (en) return en
  if (ar) return ar
  return orig || 'بدون عنوان'
}

/**
 * Secondary subtitle for cards/hero/headers.
 * Never displays CJK characters (like 一见倾心) when the drama already has an Arabic or English name.
 */
export function getDisplaySubtitle(
  drama: Pick<Drama, 'titleAr' | 'titleEn' | 'originalTitle'>,
): string {
  const display = getDisplayTitle(drama)
  const en = (drama.titleEn || '').trim()
  const ar = (drama.titleAr || '').trim()

  if (en && !CJK_CHAR_RE.test(en) && en !== display) return en
  if (ar && !CJK_CHAR_RE.test(ar) && ar !== display) return ar
  return ''
}
