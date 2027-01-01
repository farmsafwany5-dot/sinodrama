import type { AppDataBackup, Drama, PersonalDataBackup } from '../types'

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function exportAsJson(backup: AppDataBackup) {
  const dateStamp = new Date().toISOString().slice(0, 10)
  const json = JSON.stringify(backup, null, 2)
  triggerDownload(json, `sinodrama-backup-${dateStamp}.json`, 'application/json;charset=utf-8')
}

export function exportPersonalAsJson(backup: PersonalDataBackup) {
  const dateStamp = new Date().toISOString().slice(0, 10)
  const json = JSON.stringify(backup, null, 2)
  triggerDownload(
    json,
    `sinodrama-my-library-${dateStamp}.json`,
    'application/json;charset=utf-8',
  )
}

export function parseImportedPersonalJson(text: string): PersonalDataBackup {
  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, '')) as Record<string, unknown>
  } catch {
    throw new Error('تعذر قراءة الملف: تأكد أنه ملف JSON صالح وغير تالف.')
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('صيغة الملف غير صحيحة.')
  }
  const rawPrefs =
    parsed.preferences && typeof parsed.preferences === 'object'
      ? (parsed.preferences as Record<string, unknown>)
      : parsed.settings && typeof parsed.settings === 'object'
        ? (parsed.settings as Record<string, unknown>)
        : {}

  const hasAnySection =
    (parsed.userStates && typeof parsed.userStates === 'object') ||
    (parsed.watchProgress && typeof parsed.watchProgress === 'object') ||
    Array.isArray(parsed.comments) ||
    Object.keys(rawPrefs).length > 0

  if (!hasAnySection) {
    throw new Error('هذا الملف لا يحتوي على بيانات مفضلة أو سجل مشاهدة شخصي.')
  }

  const cleanPrefs = { ...rawPrefs }
  delete cleanPrefs.tmdbApiKey

  return {
    type: 'personal',
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    exportedAt:
      typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    userStates:
      parsed.userStates && typeof parsed.userStates === 'object'
        ? (parsed.userStates as PersonalDataBackup['userStates'])
        : {},
    watchProgress:
      parsed.watchProgress && typeof parsed.watchProgress === 'object'
        ? (parsed.watchProgress as PersonalDataBackup['watchProgress'])
        : {},
    comments: Array.isArray(parsed.comments)
      ? (parsed.comments as PersonalDataBackup['comments'])
      : [],
    preferences: cleanPrefs as PersonalDataBackup['preferences'],
  }
}

function escapeCsvCell(value: string | number | boolean | undefined): string {
  const str = String(value ?? '')
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function exportDramasAsCsv(dramas: Drama[]) {
  const headers = [
    'id',
    'titleAr',
    'titleEn',
    'year',
    'totalEpisodes',
    'status',
    'platform',
    'rating',
    'likesCount',
    'viewsCount',
    'genres',
    'poster',
    'backdrop',
    'introEndSeconds',
    'synopsis',
  ]
  const rows = dramas.map((d) =>
    [
      d.id,
      d.titleAr,
      d.titleEn,
      d.year,
      d.totalEpisodes,
      d.status,
      d.platform,
      d.rating,
      d.likesCount,
      d.viewsCount,
      d.genres.join('|'),
      d.poster,
      d.backdrop,
      d.introEndSeconds,
      d.synopsis,
    ]
      .map(escapeCsvCell)
      .join(','),
  )

  // Add UTF-8 BOM so Microsoft Excel reads Arabic properly
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n')
  const dateStamp = new Date().toISOString().slice(0, 10)
  triggerDownload(csv, `sinodrama-dramas-${dateStamp}.csv`, 'text/csv;charset=utf-8')
}

export function parseImportedJson(text: string): AppDataBackup {
  let parsed: Partial<AppDataBackup>
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, '')) as Partial<AppDataBackup>
  } catch {
    throw new Error('تعذر قراءة ملف JSON: تأكد أن الملف غير تالف وبصيغة JSON صالحة.')
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.dramas)) {
    throw new Error('صيغة ملف JSON غير صحيحة: لا يحتوي على قائمة مسلسلات (dramas).')
  }
  const normalizedDramas: Drama[] = parsed.dramas
    .filter((d): d is Drama => Boolean(d && typeof d === 'object' && (d.titleAr || d.titleEn)))
    .map((d, idx) => ({
      ...d,
      id: d.id || `imported-${Date.now()}-${idx}`,
      titleAr: d.titleAr || d.titleEn,
      titleEn: d.titleEn || d.titleAr,
      genres: Array.isArray(d.genres) ? d.genres : ['رومانسي'],
      cast: Array.isArray(d.cast) ? d.cast : [],
      episodes: Array.isArray(d.episodes)
        ? d.episodes.map((ep, eIdx) => ({
            ...ep,
            id: ep.id || `${d.id || idx}-ep-${eIdx + 1}`,
            number: Number(ep.number) || eIdx + 1,
            servers: Array.isArray(ep.servers) ? ep.servers : [],
            subtitles: Array.isArray(ep.subtitles) ? ep.subtitles : [],
          }))
        : [],
    }))

  return {
    version: parsed.version ?? 1,
    exportedAt: parsed.exportedAt ?? new Date().toISOString(),
    dramas: normalizedDramas,
    userStates:
      parsed.userStates && typeof parsed.userStates === 'object' ? parsed.userStates : {},
    watchProgress:
      parsed.watchProgress && typeof parsed.watchProgress === 'object' ? parsed.watchProgress : {},
    comments: Array.isArray(parsed.comments) ? parsed.comments : [],
    settings: parsed.settings as AppDataBackup['settings'],
  }
}

function parseCsvLine(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current)
      current = ''
    } else {
      current += ch
    }
  }
  result.push(current)
  return result
}

export function parseImportedCsv(text: string): Drama[] {
  const clean = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim()
  const lines = clean.split('\n').filter((l) => l.trim().length > 0)
  if (lines.length < 2) {
    throw new Error('ملف CSV فارغ أو لا يحتوي على صفوف بيانات.')
  }
  const headers = parseCsvLine(lines[0]).map((h) => h.trim())
  const dramas: Drama[] = []

  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvLine(lines[i])
    const row: Record<string, string> = {}
    headers.forEach((h, idx) => {
      row[h] = values[idx] ?? ''
    })
    if (!row.titleAr && !row.titleEn) continue
    dramas.push({
      id: row.id || `csv-${Date.now()}-${i}`,
      titleAr: row.titleAr || row.titleEn,
      titleEn: row.titleEn || row.titleAr,
      year: Number.parseInt(row.year, 10) || 2025,
      totalEpisodes: Number.parseInt(row.totalEpisodes, 10) || 12,
      status:
        row.status === 'ongoing' || row.status === 'upcoming' || row.status === 'completed'
          ? row.status
          : 'completed',
      platform: row.platform || 'iQIYI',
      rating: Math.min(100, Math.max(0, Number.parseInt(row.rating, 10) || 85)),
      likesCount: Number.parseInt(row.likesCount, 10) || 0,
      viewsCount: Number.parseInt(row.viewsCount, 10) || 0,
      genres: row.genres ? row.genres.split('|').filter(Boolean) : ['رومانسي'],
      poster: row.poster || '/images/blue-moon.jpg',
      backdrop: row.backdrop || row.poster || '/images/blue-moon.jpg',
      introEndSeconds: Number.parseInt(row.introEndSeconds, 10) || 35,
      synopsis: row.synopsis || 'تم استيراد هذا المسلسل من ملف CSV.',
      cast: [],
      episodes: [
        {
          id: `${row.id || `csv-${i}`}-ep-1`,
          number: 1,
          titleAr: 'الحلقة الأولى',
          durationMinutes: 45,
          servers: [
            {
              id: `srv-${i}-1`,
              name: 'سيرفر HLS الرئيسي',
              url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
              type: 'hls',
              quality: 'متعددة',
            },
          ],
          subtitles: [
            {
              id: `sub-${i}-1`,
              label: 'العربية',
              lang: 'ar',
              url: '/subtitles/sample-ep1-ar.vtt',
              format: 'vtt',
              isDefault: true,
            },
          ],
        },
      ],
      createdAt: new Date().toISOString(),
    })
  }
  return dramas
}
