import { Capacitor } from '@capacitor/core'
import { FirebaseCrashlytics } from '@capacitor-firebase/crashlytics'

let initialized = false

export function initializeCrashReporting(): void {
  if (initialized) return
  initialized = true

  if (Capacitor.isNativePlatform()) {
    void FirebaseCrashlytics.setEnabled({ enabled: true }).catch(() => {
      // Silently ignore if google-services.json is not yet attached on native build
    })
  }

  window.addEventListener('error', (event) => {
    reportCrash(event.error ?? new Error(event.message), 'window.error')
  })

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason instanceof Error ? event.reason : new Error(String(event.reason))
    reportCrash(reason, 'unhandledrejection')
  })
}

export function reportCrash(error: unknown, context?: string): void {
  const err = error instanceof Error ? error : new Error(String(error))
  if (Capacitor.isNativePlatform()) {
    void FirebaseCrashlytics.recordException({
      message: context ? `[${context}] ${err.message}` : err.message,
    }).catch(() => {
      // Native Crashlytics unavailable until google-services.json is added
    })
  }
  console.error('CrashReport:', context ?? 'app', err)
}

export function setCrashUserId(uid: string | null): void {
  if (!Capacitor.isNativePlatform() || !uid) return
  void FirebaseCrashlytics.setUserId({ userId: uid }).catch(() => {
    // Non-blocking
  })
}
