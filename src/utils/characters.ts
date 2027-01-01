import type { CharacterSummary, Drama } from '../types'

function stableHash(input: string): number {
  let h = 0
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0
  }
  return h
}

export function slugifyCharacter(nameEn?: string, nameAr?: string): string {
  const base = (nameEn || nameAr || 'character').trim().toLowerCase()
  const ascii = base
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return ascii || `char-${stableHash(base)}`
}

export function aggregateCharacters(dramas: Drama[]): CharacterSummary[] {
  const map = new Map<string, CharacterSummary>()

  for (const drama of dramas) {
    const isMovie = drama.mediaType === 'movie'
    for (const member of drama.cast) {
      const id = slugifyCharacter(member.nameEn, member.nameAr)
      const existing = map.get(id)
      if (!existing) {
        map.set(id, {
          id,
          nameAr: member.nameAr || member.nameEn,
          nameEn: member.nameEn || member.nameAr,
          role: member.role,
          profileUrl: member.profileUrl?.trim() || undefined,
          dramaIds: [drama.id],
          seriesIds: isMovie ? [] : [drama.id],
          movieIds: isMovie ? [drama.id] : [],
          // Deterministic initial popularity derived from the works they appear in
          baseLikes: 120 + (stableHash(id) % 1400) + Math.round(drama.likesCount * 0.08),
          samplePoster: drama.poster,
        })
      } else {
        if (!existing.dramaIds.includes(drama.id)) {
          existing.dramaIds.push(drama.id)
          if (isMovie) existing.movieIds.push(drama.id)
          else existing.seriesIds.push(drama.id)
          existing.baseLikes += Math.round(drama.likesCount * 0.05) + 45
        }
        if (!existing.role && member.role) existing.role = member.role
        if (!existing.profileUrl && member.profileUrl?.trim()) {
          existing.profileUrl = member.profileUrl.trim()
        }
      }
    }
  }

  return Array.from(map.values())
}

export function getCharacterWorks(
  character: CharacterSummary,
  dramas: Drama[],
): { series: Drama[]; movies: Drama[] } {
  const dramaMap = new Map(dramas.map((d) => [d.id, d]))
  const series: Drama[] = []
  const movies: Drama[] = []
  for (const id of character.seriesIds) {
    const d = dramaMap.get(id)
    if (d) series.push(d)
  }
  for (const id of character.movieIds) {
    const d = dramaMap.get(id)
    if (d) movies.push(d)
  }
  return { series, movies }
}
