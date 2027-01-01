import type {
  AppDataBackup,
  AppSettings,
  Drama,
  UserComment,
  UserDramaState,
  WatchProgress,
} from '../types'

/**
 * Storage abstraction layer.
 * Uses localStorage for structured, fast state and IndexedDB for larger cached payloads (e.g. TMDB responses).
 * Designed as a clean repository interface so it can be replaced later with Firebase / Supabase
 * without changing UI components.
 */

const KEYS = {
  dramas: 'sinodrama_v1_dramas',
  userStates: 'sinodrama_v1_user_states',
  watchProgress: 'sinodrama_v1_watch_progress',
  comments: 'sinodrama_v1_comments',
  settings: 'sinodrama_v1_settings',
  searchHistory: 'sinodrama_v1_search_history',
} as const

export const DEFAULT_SETTINGS: AppSettings = {
  autoPlayNext: true,
  skipIntroAuto: true,
  defaultQuality: 'auto',
  tmdbApiKey: '',
  userName: 'مشاهد سينو دراما',
  subtitleStyle: {
    fontSize: 20,
    color: '#ffffff',
    bgOpacity: 0.72,
    bottomOffset: 68,
  },
}

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch (err) {
    console.warn(`[storage] Failed to read key "${key}":`, err)
    return fallback
  }
}

function safeWrite<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (err) {
    console.warn(`[storage] Failed to write key "${key}":`, err)
    return false
  }
}

export const storageService = {
  getDramas(seedFallback: Drama[]): Drama[] {
    const stored = safeRead<Drama[] | null>(KEYS.dramas, null)
    if (!stored || !Array.isArray(stored) || stored.length === 0) {
      return seedFallback
    }
    return stored
  },
  saveDramas(dramas: Drama[]): boolean {
    return safeWrite(KEYS.dramas, dramas)
  },

  getUserStates(seedFallback: Record<string, UserDramaState> = {}): Record<string, UserDramaState> {
    const stored = safeRead<Record<string, UserDramaState> | null>(KEYS.userStates, null)
    return stored ?? seedFallback
  },
  saveUserStates(states: Record<string, UserDramaState>): boolean {
    return safeWrite(KEYS.userStates, states)
  },

  getWatchProgress(seedFallback: Record<string, WatchProgress> = {}): Record<string, WatchProgress> {
    const stored = safeRead<Record<string, WatchProgress> | null>(KEYS.watchProgress, null)
    return stored ?? seedFallback
  },
  saveWatchProgress(progress: Record<string, WatchProgress>): boolean {
    return safeWrite(KEYS.watchProgress, progress)
  },

  getComments(seedFallback: UserComment[] = []): UserComment[] {
    const stored = safeRead<UserComment[] | null>(KEYS.comments, null)
    return stored ?? seedFallback
  },
  saveComments(comments: UserComment[]): boolean {
    return safeWrite(KEYS.comments, comments)
  },

  getSettings(): AppSettings {
    const stored = safeRead<Partial<AppSettings>>(KEYS.settings, {})
    const migrationKey = 'sinodrama_v2_intro_skip_default'
    let skipIntroAuto = stored.skipIntroAuto ?? DEFAULT_SETTINGS.skipIntroAuto
    try {
      if (!localStorage.getItem(migrationKey)) {
        skipIntroAuto = true
        localStorage.setItem(migrationKey, '1')
        const next: AppSettings = {
          ...DEFAULT_SETTINGS,
          ...stored,
          skipIntroAuto: true,
          subtitleStyle: {
            ...DEFAULT_SETTINGS.subtitleStyle,
            ...(stored.subtitleStyle ?? {}),
          },
        }
        safeWrite(KEYS.settings, next)
      }
    } catch {
      // Ignore storage restrictions
    }
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      skipIntroAuto,
      subtitleStyle: {
        ...DEFAULT_SETTINGS.subtitleStyle,
        ...(stored.subtitleStyle ?? {}),
      },
    }
  },
  saveSettings(settings: AppSettings): boolean {
    return safeWrite(KEYS.settings, settings)
  },

  getSearchHistory(): string[] {
    return safeRead<string[]>(KEYS.searchHistory, [])
  },
  saveSearchHistory(history: string[]): boolean {
    return safeWrite(KEYS.searchHistory, history.slice(0, 8))
  },

  clearWatchHistory(): void {
    localStorage.removeItem(KEYS.watchProgress)
  },

  exportBackup(data: Omit<AppDataBackup, 'version' | 'exportedAt'>): AppDataBackup {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      ...data,
    }
  },
}

// Lightweight IndexedDB cache store for TMDB metadata & heavy objects
const DB_NAME = 'sinodrama_cache_db'
const STORE_NAME = 'kv_cache'
const DB_VERSION = 1

function openCacheDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export const cacheDb = {
  async get<T>(key: string): Promise<T | null> {
    try {
      const db = await openCacheDb()
      return await new Promise<T | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly')
        const store = tx.objectStore(STORE_NAME)
        const req = store.get(key)
        req.onsuccess = () => resolve((req.result as T | undefined) ?? null)
        req.onerror = () => resolve(null)
      })
    } catch {
      return null
    }
  },
  async set<T>(key: string, value: T): Promise<void> {
    try {
      const db = await openCacheDb()
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite')
        const store = tx.objectStore(STORE_NAME)
        store.put(value, key)
        tx.oncomplete = () => resolve()
        tx.onerror = () => resolve()
      })
    } catch {
      // ignore quota/private mode errors silently
    }
  },
  async clear(): Promise<void> {
    try {
      const db = await openCacheDb()
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite')
        tx.objectStore(STORE_NAME).clear()
        tx.oncomplete = () => resolve()
        tx.onerror = () => resolve()
      })
    } catch {
      // ignore
    }
  },
}

// Separate IndexedDB database for user-selected local video files (never wiped by TMDB cache clear)
const MEDIA_DB_NAME = 'sinodrama_media_db'
const MEDIA_STORE_NAME = 'local_videos'
const MEDIA_DB_VERSION = 1
export const LOCAL_VIDEO_PREFIX = 'idb://local-video/'

interface StoredLocalVideo {
  id: string
  blob: Blob
  name: string
  type: string
  size: number
  savedAt: number
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('المتصفح لا يدعم حفظ ملفات الفيديو محلياً (IndexedDB).'))
      return
    }
    const req = indexedDB.open(MEDIA_DB_NAME, MEDIA_DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
        db.createObjectStore(MEDIA_STORE_NAME, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('تعذر فتح قاعدة تخزين الفيديو المحلية.'))
  })
}

export const localVideoDb = {
  isLocalVideoUrl(url: string): boolean {
    return url.startsWith(LOCAL_VIDEO_PREFIX)
  },

  async save(file: File): Promise<{ url: string; id: string }> {
    const id = `vid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const record: StoredLocalVideo = {
      id,
      blob: file,
      name: file.name,
      type: file.type || 'video/mp4',
      size: file.size,
      savedAt: Date.now(),
    }
    const db = await openMediaDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite')
      tx.objectStore(MEDIA_STORE_NAME).put(record)
      tx.oncomplete = () => resolve()
      tx.onerror = () =>
        reject(tx.error ?? new Error('تعذر حفظ الفيديو في الجهاز (قد لا توجد مساحة كافية).'))
    })
    return { id, url: `${LOCAL_VIDEO_PREFIX}${id}` }
  },

  async getObjectUrl(idbUrl: string): Promise<{ objectUrl: string; name: string } | null> {
    if (!this.isLocalVideoUrl(idbUrl)) return null
    const id = idbUrl.slice(LOCAL_VIDEO_PREFIX.length)
    try {
      const db = await openMediaDb()
      const record = await new Promise<StoredLocalVideo | undefined>((resolve) => {
        const tx = db.transaction(MEDIA_STORE_NAME, 'readonly')
        const req = tx.objectStore(MEDIA_STORE_NAME).get(id)
        req.onsuccess = () => resolve(req.result as StoredLocalVideo | undefined)
        req.onerror = () => resolve(undefined)
      })
      if (!record?.blob) return null
      return { objectUrl: URL.createObjectURL(record.blob), name: record.name }
    } catch {
      return null
    }
  },

  async remove(idbUrl: string): Promise<void> {
    if (!this.isLocalVideoUrl(idbUrl)) return
    const id = idbUrl.slice(LOCAL_VIDEO_PREFIX.length)
    try {
      const db = await openMediaDb()
      await new Promise<void>((resolve) => {
        const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite')
        tx.objectStore(MEDIA_STORE_NAME).delete(id)
        tx.oncomplete = () => resolve()
        tx.onerror = () => resolve()
      })
    } catch {
      // ignore cleanup errors
    }
  },
}

export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

// Separate IndexedDB database for admin-uploaded Arabic subtitle files (.srt / .vtt)
const SUB_DB_NAME = 'sinodrama_subtitles_db'
const SUB_STORE_NAME = 'local_subtitles'
const SUB_DB_VERSION = 1
export const LOCAL_SUBTITLE_PREFIX = 'idb-sub://local-sub/'

interface StoredLocalSubtitle {
  id: string
  name: string
  format: 'srt' | 'vtt'
  text: string
  cueCount: number
  savedAt: number
}

function openSubtitleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('المتصفح لا يدعم حفظ ملفات الترجمة محلياً (IndexedDB).'))
      return
    }
    const req = indexedDB.open(SUB_DB_NAME, SUB_DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(SUB_STORE_NAME)) {
        db.createObjectStore(SUB_STORE_NAME, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('تعذر فتح قاعدة تخزين الترجمة المحلية.'))
  })
}

export const localSubtitleDb = {
  isLocalSubtitleUrl(url: string): boolean {
    return url.startsWith(LOCAL_SUBTITLE_PREFIX)
  },

  async save(
    name: string,
    format: 'srt' | 'vtt',
    text: string,
    cueCount: number,
  ): Promise<{ id: string; url: string }> {
    const id = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const record: StoredLocalSubtitle = {
      id,
      name,
      format,
      text,
      cueCount,
      savedAt: Date.now(),
    }
    const db = await openSubtitleDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SUB_STORE_NAME, 'readwrite')
      tx.objectStore(SUB_STORE_NAME).put(record)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('تعذر حفظ ملف الترجمة محلياً.'))
    })
    return { id, url: `${LOCAL_SUBTITLE_PREFIX}${id}` }
  },

  async getText(idbUrl: string): Promise<{ text: string; name: string; format: 'srt' | 'vtt' } | null> {
    if (!this.isLocalSubtitleUrl(idbUrl)) return null
    const id = idbUrl.slice(LOCAL_SUBTITLE_PREFIX.length)
    try {
      const db = await openSubtitleDb()
      const record = await new Promise<StoredLocalSubtitle | undefined>((resolve) => {
        const tx = db.transaction(SUB_STORE_NAME, 'readonly')
        const req = tx.objectStore(SUB_STORE_NAME).get(id)
        req.onsuccess = () => resolve(req.result as StoredLocalSubtitle | undefined)
        req.onerror = () => resolve(undefined)
      })
      if (!record?.text) return null
      return { text: record.text, name: record.name, format: record.format }
    } catch {
      return null
    }
  },

  async remove(idbUrl: string): Promise<void> {
    if (!this.isLocalSubtitleUrl(idbUrl)) return
    const id = idbUrl.slice(LOCAL_SUBTITLE_PREFIX.length)
    try {
      const db = await openSubtitleDb()
      await new Promise<void>((resolve) => {
        const tx = db.transaction(SUB_STORE_NAME, 'readwrite')
        tx.objectStore(SUB_STORE_NAME).delete(id)
        tx.oncomplete = () => resolve()
        tx.onerror = () => resolve()
      })
    } catch {
      // ignore cleanup errors
    }
  },
}

