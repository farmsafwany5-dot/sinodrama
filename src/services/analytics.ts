import { getAnalytics, isSupported, logEvent } from 'firebase/analytics'
import type { Analytics } from 'firebase/analytics'
import { doc, getDoc, increment, setDoc } from 'firebase/firestore'
import { adminDb, app, auth, db, firebaseConfig } from './firebase'

const SESSION_VISIT_KEY = 'sinodrama_analytics_visit_logged'
const SESSION_PWA_OPEN_KEY = 'sinodrama_analytics_pwa_open_logged'
const LOCAL_PWA_INSTALLED_KEY = 'sinodrama_analytics_pwa_installed_logged'

let analyticsInstance: Analytics | null = null
let initAttempted = false
let initPromise: Promise<Analytics | null> | null = null
let sessionTrackedInMemory = false
let pwaListenerAttached = false

export interface AppUsageStats {
  totalVisits: number
  totalInstalls: number
}

function safeSessionGet(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function safeSessionSet(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value)
  } catch {
    // Ignore storage restriction errors (e.g. strict incognito)
  }
}

function safeLocalGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function safeLocalSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Ignore storage restriction errors
  }
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false
  try {
    if (window.matchMedia?.('(display-mode: standalone)').matches) return true
    const nav = window.navigator as Navigator & { standalone?: boolean }
    return Boolean(nav.standalone)
  } catch {
    return false
  }
}

export function getMeasurementId(): string {
  const fromConfig =
    'measurementId' in firebaseConfig && typeof firebaseConfig.measurementId === 'string'
      ? firebaseConfig.measurementId.trim()
      : ''
  const fromEnv = (import.meta.env.VITE_FIREBASE_MEASUREMENT_ID as string | undefined)?.trim() ?? ''
  return fromConfig || fromEnv
}

export async function initializeAnalytics(): Promise<Analytics | null> {
  if (initAttempted) return analyticsInstance
  if (initPromise) return initPromise

  initPromise = (async () => {
    try {
      const measurementId = getMeasurementId()
      if (!measurementId) {
        initAttempted = true
        return null
      }
      const supported = await isSupported()
      if (!supported) {
        initAttempted = true
        return null
      }
      analyticsInstance = getAnalytics(app)
      initAttempted = true
      return analyticsInstance
    } catch (err) {
      initAttempted = true
      console.warn('Firebase Analytics initialization skipped:', err)
      return null
    } finally {
      initPromise = null
    }
  })()

  return initPromise
}

export function trackEvent(name: string, params?: Record<string, string | number | boolean>): void {
  try {
    if (analyticsInstance) {
      logEvent(analyticsInstance, name, params)
    }
  } catch {
    // Non-blocking analytics
  }
}

async function incrementAppStat(field: 'totalVisits' | 'totalInstalls'): Promise<void> {
  try {
    if (!auth.currentUser) return
    const statsRef = doc(db, 'stats', 'app')
    await setDoc(statsRef, { [field]: increment(1) }, { merge: true })
  } catch {
    // Non-blocking: ignore if offline, ad-blocked, or stats/app rules are not yet deployed
  }
}

/**
 * Logs `app_visit` (and `pwa_open_installed` when opened from the installed icon)
 * strictly once per browser session, and increments `stats/app.totalVisits` safely.
 */
export async function trackAppSession(): Promise<void> {
  if (typeof window === 'undefined' || sessionTrackedInMemory) return
  sessionTrackedInMemory = true

  await initializeAnalytics()

  const standalone = isStandalonePwa()

  if (!safeSessionGet(SESSION_VISIT_KEY)) {
    safeSessionSet(SESSION_VISIT_KEY, '1')
    trackEvent('app_visit', {
      display_mode: standalone ? 'standalone' : 'browser',
    })
    void incrementAppStat('totalVisits')
  }

  if (standalone && !safeSessionGet(SESSION_PWA_OPEN_KEY)) {
    safeSessionSet(SESSION_PWA_OPEN_KEY, '1')
    trackEvent('pwa_open_installed')
  }
}

/**
 * Listens once for the browser `appinstalled` event and logs `pwa_installed`
 * + increments `stats/app.totalInstalls` at most once per device via localStorage.
 */
export function setupPwaInstallTracking(): () => void {
  if (typeof window === 'undefined' || pwaListenerAttached) {
    return () => {}
  }

  const handleAppInstalled = () => {
    if (safeLocalGet(LOCAL_PWA_INSTALLED_KEY)) return
    safeLocalSet(LOCAL_PWA_INSTALLED_KEY, '1')
    void initializeAnalytics().then(() => {
      trackEvent('pwa_installed')
    })
    void incrementAppStat('totalInstalls')
  }

  window.addEventListener('appinstalled', handleAppInstalled)
  pwaListenerAttached = true

  return () => {
    window.removeEventListener('appinstalled', handleAppInstalled)
    pwaListenerAttached = false
  }
}

/**
 * Reads aggregate visit/install counters from `stats/app` inside verified Admin Mode only.
 * Uses `adminDb` (isolated secondary Firebase app) so regular viewer sessions never mix.
 */
export async function fetchAppStats(): Promise<AppUsageStats | null> {
  try {
    const snap = await getDoc(doc(adminDb, 'stats', 'app'))
    if (!snap.exists()) {
      return { totalVisits: 0, totalInstalls: 0 }
    }
    const data = snap.data()
    return {
      totalVisits: typeof data.totalVisits === 'number' ? data.totalVisits : 0,
      totalInstalls: typeof data.totalInstalls === 'number' ? data.totalInstalls : 0,
    }
  } catch {
    return null
  }
}
