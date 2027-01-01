import { WEEK_DAYS } from '../types'
import type { Drama, DramaSeason } from '../types'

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
    return Math.min(100, Math.round(drama.arabRating))
  }
  // Slight deterministic variance based on likes & global rating for Arab audience chart
  const offset = (stableHash(drama.id) % 9) - 3
  return Math.min(100, Math.max(60, Math.round(drama.rating + offset)))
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
