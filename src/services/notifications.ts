import { Capacitor } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging'
import { app } from './firebase'

export interface PushSetupResult {
  ok: boolean
  token?: string
  message: string
}

const TOKEN_STORAGE_KEY = 'sinodrama_fcm_token'

export function getSavedFcmToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

function saveFcmToken(token: string) {
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token)
  } catch {
    // Ignore quota errors
  }
}

export async function enablePushNotifications(
  onForegroundMessage: (title: string, body: string) => void,
): Promise<PushSetupResult> {
  // Native Android (Capacitor PushNotifications / FCM)
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await PushNotifications.requestPermissions()
      if (perm.receive !== 'granted') {
        return { ok: false, message: 'تم رفض إذن الإشعارات من إعدادات الجهاز.' }
      }
      await PushNotifications.removeAllListeners()
      const tokenPromise = new Promise<string>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('انتهت مهلة التسجيل.')), 12000)
        void PushNotifications.addListener('registration', (token) => {
          window.clearTimeout(timer)
          saveFcmToken(token.value)
          resolve(token.value)
        })
        void PushNotifications.addListener('registrationError', (err) => {
          window.clearTimeout(timer)
          reject(new Error(err.error || 'تعذر تسجيل الإشعارات.'))
        })
      })
      await PushNotifications.addListener('pushNotificationReceived', (notification) => {
        onForegroundMessage(
          notification.title || 'إشعار جديد',
          notification.body || 'تمت إضافة حلقة أو تحديث جديد على سينو دراما.',
        )
      })
      await PushNotifications.register()
      const token = await tokenPromise
      return {
        ok: true,
        token,
        message: 'تم تفعيل إشعارات التطبيق بنجاح عبر Firebase Cloud Messaging.',
      }
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error
            ? `تعذر تفعيل الإشعارات الأصلية: ${err.message}`
            : 'تأكد من إضافة ملف google-services.json داخل android/app لتشغيل إشعارات Android.',
      }
    }
  }

  // Web / PWA (Firebase Cloud Messaging)
  try {
    const supported = await isSupported()
    if (!supported || typeof Notification === 'undefined') {
      return { ok: false, message: 'هذا المتصفح لا يدعم إشعارات الويب (Web Push).' }
    }
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      return { ok: false, message: 'تم رفض إذن الإشعارات في المتصفح.' }
    }

    const messaging = getMessaging(app)
    onMessage(messaging, (payload) => {
      onForegroundMessage(
        payload.notification?.title || 'إشعار جديد — سينو دراما',
        payload.notification?.body || 'تحقق من أحدث الحلقات المضافة!',
      )
    })

    const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined)?.trim()
    if (!vapidKey) {
      return {
        ok: true,
        message: 'تم السماح بالإشعارات داخل التطبيق (أضف VITE_FIREBASE_VAPID_KEY لاستقبال إشعارات الخلفية).',
      }
    }

    const registration = await navigator.serviceWorker?.ready
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    })
    if (token) {
      saveFcmToken(token)
      return {
        ok: true,
        token,
        message: 'تم تفعيل إشعارات الحلقات الجديدة بنجاح!',
      }
    }
    return { ok: false, message: 'لم يتم إرجاع رمز FCM لهذا الجهاز.' }
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'تعذر تفعيل إشعارات Firebase.',
    }
  }
}
