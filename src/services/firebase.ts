import { getApps, initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

/**
 * Firebase configuration for the SinoDrama project (`sino-drama`).
 *
 * Dual-app isolation:
 * - Default `app` (`auth`, `db`): Regular viewer accounts (Email/Password + Google Sign-In)
 *   used for syncing per-user favorites, watch history, comments, and likes.
 * - Secondary `adminApp` (`adminAuth`, `adminDb`): Strictly isolated Admin Mode session
 *   unlocked via 5 consecutive taps on the logo so regular viewer accounts can never mix
 *   with or unlock admin permissions.
 */
const envMeasurementId = (import.meta.env.VITE_FIREBASE_MEASUREMENT_ID as string | undefined)?.trim()

export const firebaseConfig = {
  apiKey: 'AIzaSyCt5Zfi5StkAPVdEfejR1MhU5RNNcN0rz8',
  authDomain: 'sino-drama.firebaseapp.com',
  projectId: 'sino-drama',
  storageBucket: 'sino-drama.firebasestorage.app',
  messagingSenderId: '666632918872',
  appId: '1:666632918872:web:0c322f3c92c328f8c9372d',
  ...(envMeasurementId ? { measurementId: envMeasurementId } : {}),
} as const

export const app = getApps().find((a) => a.name === '[DEFAULT]') ?? initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const db = getFirestore(app)
export const googleProvider = new GoogleAuthProvider()

const ADMIN_APP_NAME = 'sinodrama-admin'
export const adminApp =
  getApps().find((a) => a.name === ADMIN_APP_NAME) ?? initializeApp(firebaseConfig, ADMIN_APP_NAME)
export const adminAuth = getAuth(adminApp)
export const adminDb = getFirestore(adminApp)

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : ''
  switch (code) {
    case 'auth/invalid-email':
      return 'صيغة البريد الإلكتروني غير صحيحة.'
    case 'auth/email-already-in-use':
      return 'هذا البريد الإلكتروني مسجّل بالفعل. جرّب تسجيل الدخول.'
    case 'auth/weak-password':
      return 'كلمة المرور ضعيفة. يرجى استخدام 6 أحرف على الأقل.'
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'
    case 'auth/user-disabled':
      return 'تم تعطيل هذا الحساب في Firebase Console.'
    case 'auth/too-many-requests':
      return 'محاولات كثيرة جداً. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.'
    case 'auth/network-request-failed':
      return 'تعذر الاتصال بالشبكة. تحقق من اتصال الإنترنت وحاول مجدداً.'
    case 'auth/popup-closed-by-user':
      return 'تم إغلاق نافذة تسجيل الدخول عبر Google قبل الإكمال.'
    case 'auth/popup-blocked':
      return 'تم حظر نافذة Google المنبثقة. اسمح بالنوافذ المنبثقة لهذا الموقع وحاول مجدداً.'
    case 'auth/unauthorized-domain':
      return 'هذا النطاق غير مضاف في Authorized domains داخل Firebase Authentication.'
    case 'auth/operation-not-allowed':
      return 'طريقة تسجيل الدخول هذه غير مفعّلة بعد في Firebase Authentication لمشروع sino-drama.'
    default:
      return error instanceof Error ? error.message : 'تعذر إتمام المصادقة. حاول مرة أخرى.'
  }
}

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const

export type OperationTypeValue = (typeof OperationType)[keyof typeof OperationType]

export interface FirestoreErrorInfo {
  error: string
  operationType: OperationTypeValue
  path: string | null
  projectId: string
}

export function formatFirestoreErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error)
  const lower = raw.toLowerCase()
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'صلاحيات Firestore غير مفعّلة لهذه العملية (permission-denied). راجع قواعد الأمان (Rules) في لوحة Firebase لمشروع sino-drama.'
  }
  if (lower.includes('unavailable') || lower.includes('offline') || lower.includes('failed to fetch')) {
    return 'تعذر الوصول إلى Firestore حالياً (قد يكون الجهاز غير متصل بالإنترنت). سيعمل التطبيق بالنسخة المحلية مؤقتاً.'
  }
  if (lower.includes('not-found') || lower.includes('does not exist')) {
    return 'قاعدة بيانات Firestore غير منشأة بعد في مشروع sino-drama. أنشئ قاعدة بيانات (default) من Firebase Console.'
  }
  return raw
}

export function logFirestoreError(
  error: unknown,
  operationType: OperationTypeValue,
  path: string | null,
): string {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    projectId: firebaseConfig.projectId,
  }
  console.error('Firestore Error:', JSON.stringify(errInfo))
  return formatFirestoreErrorMessage(error)
}
