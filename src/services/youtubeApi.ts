/**
 * YouTube IFrame Player API loader & minimal strict TypeScript types.
 * Loads `https://www.youtube.com/iframe_api` once as a singleton promise so
 * VideoPlayer can drive YouTube playback exclusively through the app's own controls.
 */

export const YT_PLAYER_STATE = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const

export interface YTPlayerInstance {
  playVideo: () => void
  pauseVideo: () => void
  stopVideo: () => void
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void
  getCurrentTime: () => number
  getDuration: () => number
  getVideoLoadedFraction: () => number
  getPlayerState: () => number
  mute: () => void
  unMute: () => void
  isMuted: () => boolean
  setVolume: (volume: number) => void
  getVolume: () => number
  setPlaybackRate: (rate: number) => void
  getPlaybackRate: () => number
  getAvailablePlaybackRates: () => number[]
  getAvailableQualityLevels: () => string[]
  setPlaybackQuality: (quality: string) => void
  destroy: () => void
}

export interface YTPlayerOptions {
  videoId?: string
  host?: string
  width?: string | number
  height?: string | number
  playerVars?: Record<string, string | number>
  events?: {
    onReady?: (event: { target: YTPlayerInstance }) => void
    onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void
    onError?: (event: { data: number; target: YTPlayerInstance }) => void
  }
}

export interface YTNamespace {
  Player: new (element: HTMLElement | string, options: YTPlayerOptions) => YTPlayerInstance
}

declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

let apiPromise: Promise<YTNamespace> | null = null

export function extractYoutubeId(url: string): string | null {
  const raw = (url || '').trim()
  if (!raw) return null
  const patterns = [
    /(?:youtube\.com|youtube-nocookie\.com)\/embed\/([a-zA-Z0-9_-]{6,})/i,
    /(?:youtube\.com|m\.youtube\.com)\/watch\?.*?[?&]?v=([a-zA-Z0-9_-]{6,})/i,
    /youtu\.be\/([a-zA-Z0-9_-]{6,})/i,
    /(?:youtube\.com|m\.youtube\.com)\/shorts\/([a-zA-Z0-9_-]{6,})/i,
    /(?:youtube\.com|m\.youtube\.com)\/live\/([a-zA-Z0-9_-]{6,})/i,
  ]
  for (const re of patterns) {
    const match = raw.match(re)
    if (match?.[1]) return match[1]
  }
  return null
}

export function buildYoutubeEmbedUrl(videoId: string): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null'
      ? window.location.origin
      : ''
  const params = new URLSearchParams({
    enablejsapi: '1',
    playsinline: '1',
    rel: '0',
    controls: '1',
    iv_load_policy: '3',
    cc_load_policy: '1',
    cc_lang_pref: 'ar',
  })
  if (origin) {
    params.set('origin', origin)
  }
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`
}

export function formatYoutubeError(code: number): string {
  switch (code) {
    case 2:
      return 'رابط فيديو YouTube غير صالح. جرّب سيرفراً بديلاً.'
    case 5:
      return 'تعذر تشغيل هذا الفيديو داخل مشغل HTML5. جرّب السيرفر التالي.'
    case 100:
      return 'هذا الفيديو محذوف أو خاص على YouTube.'
    case 101:
    case 150:
      return 'صاحب الفيديو عطّل التشغيل المضمّن خارج موقع YouTube. يرجى اختيار سيرفر آخر.'
    default:
      return 'تعذر تشغيل فيديو YouTube حالياً. جرّب إعادة المحاولة أو التبديل لسيرفر بديل.'
  }
}

export function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube API requires a browser environment'))
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT)
  }
  if (apiPromise) {
    return apiPromise
  }

  apiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady
    let settled = false

    const timeout = window.setTimeout(() => {
      if (settled) return
      settled = true
      apiPromise = null
      reject(new Error('انتهت مهلة تحميل YouTube IFrame API. تحقق من اتصال الإنترنت.'))
    }, 15000)

    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') prevReady()
      if (settled) return
      settled = true
      window.clearTimeout(timeout)
      if (window.YT?.Player) {
        resolve(window.YT)
      } else {
        apiPromise = null
        reject(new Error('تعذر تهيئة YouTube Player API.'))
      }
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="youtube.com/iframe_api"]',
    )
    if (!existing) {
      const script = document.createElement('script')
      script.src = 'https://www.youtube.com/iframe_api'
      script.async = true
      script.onerror = () => {
        if (settled) return
        settled = true
        window.clearTimeout(timeout)
        apiPromise = null
        reject(new Error('تعذر تحميل مكتبة YouTube IFrame API.'))
      }
      document.head.appendChild(script)
    }
  })

  return apiPromise
}
