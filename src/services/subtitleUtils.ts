export interface SubtitleCue {
  id: number
  start: number // seconds
  end: number // seconds
  text: string
}

/**
 * Decode an ArrayBuffer cleanly trying UTF-8 first, falling back to Windows-1256 (common legacy Arabic SRT encoding)
 */
export function decodeSubtitleBuffer(buffer: ArrayBuffer): string {
  const utf8Decoder = new TextDecoder('utf-8', { fatal: false })
  const utf8Text = utf8Decoder.decode(buffer)

  // Detect replacement characters which indicate non-UTF-8 legacy encoding (e.g., Windows-1256 Arabic)
  const replacementCount = (utf8Text.match(/\uFFFD/g) || []).length
  if (replacementCount > 2) {
    try {
      const win1256 = new TextDecoder('windows-1256')
      return win1256.decode(buffer)
    } catch {
      return utf8Text
    }
  }
  return utf8Text
}

/**
 * Remove UTF-8 BOM and normalize line endings
 */
function normalizeText(raw: string): string {
  return raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
}

/**
 * Convert SRT subtitle content to standard WebVTT format preserving Arabic UTF-8 characters
 */
export function srtToVtt(srtContent: string): string {
  const clean = normalizeText(srtContent)
  if (clean.startsWith('WEBVTT')) {
    return clean
  }
  const converted = clean.replace(
    /(\d{2}:\d{2}:\d{2}),(\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}),(\d{3})/g,
    '$1.$2 --> $3.$4',
  )
  return `WEBVTT\n\n${converted}\n`
}

/**
 * Convert a timestamp like 00:01:23.450 or 01:23,450 into seconds
 */
function parseTimestamp(ts: string): number {
  const clean = ts.trim().replace(',', '.')
  const parts = clean.split(':').map((p) => Number.parseFloat(p))
  if (parts.some((n) => Number.isNaN(n))) return 0
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2]
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1]
  }
  return parts[0] || 0
}

/**
 * Parse VTT or SRT string into structured cues for customizable RTL Arabic overlay rendering
 */
export function parseSubtitles(raw: string): SubtitleCue[] {
  const vtt = srtToVtt(raw)
  const blocks = vtt.split(/\n{2,}/)
  const cues: SubtitleCue[] = []
  let nextId = 1

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
    if (lines.length === 0) continue
    if (lines[0].startsWith('WEBVTT') || lines[0].startsWith('NOTE') || lines[0].startsWith('STYLE')) {
      continue
    }

    const timingIndex = lines.findIndex((line) => line.includes('-->'))
    if (timingIndex === -1) continue

    const timingLine = lines[timingIndex]
    const [startRaw, endAndSettings] = timingLine.split('-->')
    if (!startRaw || !endAndSettings) continue
    const endRaw = endAndSettings.trim().split(/\s+/)[0]

    const start = parseTimestamp(startRaw)
    const end = parseTimestamp(endRaw)
    const text = lines
      .slice(timingIndex + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '') // strip inline HTML tags safely
      .trim()

    if (text && end > start) {
      cues.push({ id: nextId++, start, end, text })
    }
  }

  return cues
}

/**
 * Fetch and parse a remote or local subtitle URL (.vtt or .srt)
 */
export async function loadSubtitleFromUrl(url: string): Promise<SubtitleCue[]> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`تعذر تحميل ملف الترجمة (${response.status})`)
  }
  const buffer = await response.arrayBuffer()
  const text = decodeSubtitleBuffer(buffer)
  return parseSubtitles(text)
}

/**
 * Create a Blob URL for native WebVTT <track> fallback if needed
 */
export function createVttBlobUrl(raw: string): string {
  const vtt = srtToVtt(raw)
  const blob = new Blob([vtt], { type: 'text/vtt;charset=utf-8' })
  return URL.createObjectURL(blob)
}
