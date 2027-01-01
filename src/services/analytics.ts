import { getAnalytics, isSupported, logEvent } from 'firebase/analytics'
import type { Analytics } from 'firebase/analytics'
import { app } from './firebase'

let analyticsInstance: Analytics | null = null
let initAttempted = false

export async function initializeAnalytics(): Promise<Analytics | null> {
  if (initAttempted) return analyticsInstance
  initAttempted = true
  try {
    const measurementId = (import.meta.env.VITE_FIREBASE_MEASUREMENT_ID as string | undefined)?.trim()
    // Avoid runtime initialization errors if measurementId is not yet configured in firebaseConfig
    if (!measurementId) return null
    const supported = await isSupported()
    if (!supported) return null
    analyticsInstance = getAnalytics(app)
    return analyticsInstance
  } catch (err) {
    console.warn('Firebase Analytics initialization skipped:', err)
    return null
  }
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
