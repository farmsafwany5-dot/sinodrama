import { Capacitor } from '@capacitor/core'
import {
  AdMob,
  BannerAdPosition,
  BannerAdSize,
  type BannerAdOptions,
} from '@capacitor-community/admob'

/**
 * Official Google AdMob test unit IDs (used safely until you set real IDs via .env).
 * Replace via:
 * - VITE_ADMOB_BANNER_ID
 * - VITE_ADMOB_INTERSTITIAL_ID
 * - VITE_ADMOB_TESTING=false (for production builds only)
 */
const DEFAULT_TEST_BANNER_ID = 'ca-app-pub-3940256099942544/6300978111'
const DEFAULT_TEST_INTERSTITIAL_ID = 'ca-app-pub-3940256099942544/1033173712'

const BANNER_AD_ID =
  (import.meta.env.VITE_ADMOB_BANNER_ID as string | undefined)?.trim() || DEFAULT_TEST_BANNER_ID
const INTERSTITIAL_AD_ID =
  (import.meta.env.VITE_ADMOB_INTERSTITIAL_ID as string | undefined)?.trim() ||
  DEFAULT_TEST_INTERSTITIAL_ID
const IS_TESTING =
  ((import.meta.env.VITE_ADMOB_TESTING as string | undefined)?.trim().toLowerCase() ?? 'true') !==
  'false'

let initialized = false
let bannerShowing = false
let actionCounter = 0
let lastInterstitialAt = 0

export const ADMOB_INFO = {
  isNative: Capacitor.isNativePlatform(),
  usingTestIds:
    BANNER_AD_ID === DEFAULT_TEST_BANNER_ID ||
    INTERSTITIAL_AD_ID === DEFAULT_TEST_INTERSTITIAL_ID,
  bannerUnitId: BANNER_AD_ID,
  interstitialUnitId: INTERSTITIAL_AD_ID,
}

export async function initializeAdMob(): Promise<void> {
  if (!Capacitor.isNativePlatform() || initialized) return
  try {
    await AdMob.initialize({
      initializeForTesting: IS_TESTING,
    })
    initialized = true
  } catch (err) {
    console.warn('AdMob initialization skipped:', err)
  }
}

export async function showBannerAd(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  try {
    if (!initialized) await initializeAdMob()
    if (bannerShowing) return
    const options: BannerAdOptions = {
      adId: BANNER_AD_ID,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 64, // Clear the mobile BottomNav bar
      isTesting: IS_TESTING,
    }
    await AdMob.showBanner(options)
    bannerShowing = true
  } catch (err) {
    console.warn('AdMob banner failed:', err)
  }
}

export async function hideBannerAd(): Promise<void> {
  if (!Capacitor.isNativePlatform() || !bannerShowing) return
  try {
    await AdMob.hideBanner()
    bannerShowing = false
  } catch (err) {
    console.warn('AdMob hide banner failed:', err)
  }
}

/**
 * Shows an interstitial ad with frequency capping (every 3rd playback action
 * and at least 3 minutes between interstitials) to preserve a clean viewing UX.
 */
export async function maybeShowInterstitialAd(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  actionCounter += 1
  const now = Date.now()
  if (actionCounter < 3 || now - lastInterstitialAt < 180_000) return
  try {
    if (!initialized) await initializeAdMob()
    await AdMob.prepareInterstitial({
      adId: INTERSTITIAL_AD_ID,
      isTesting: IS_TESTING,
    })
    await AdMob.showInterstitial()
    actionCounter = 0
    lastInterstitialAt = now
  } catch (err) {
    console.warn('AdMob interstitial skipped:', err)
  }
}
