import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

/**
 * Firebase configuration for the SinoDrama project (`sino-drama`).
 * Firestore is used for syncing the shared dramas & episodes catalog across devices,
 * Firebase Auth (Email/Password) secures admin write/delete operations,
 * while per-user player settings, favorites, watch progress, and ratings remain in localStorage.
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyCt5Zfi5StkAPVdEfejR1MhU5RNNcN0rz8',
  authDomain: 'sino-drama.firebaseapp.com',
  projectId: 'sino-drama',
  storageBucket: 'sino-drama.firebasestorage.app',
  messagingSenderId: '666632918872',
  appId: '1:666632918872:web:0c322f3c92c328f8c9372d',
} as const

export const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const db = getFirestore(app)

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : ''
  switch (code) {
    case 'auth/invalid-email':
      return 'صيغة البريد الإلكتروني غير صحيحة.'
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'
    case 'auth/user-disabled':
      return 'تم تعطيل حساب الأدمن هذا في Firebase Console.'
    case 'auth/too-many-requests':
      return 'محاولات دخول كثيرة جداً. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.'
    case 'auth/network-request-failed':
      return 'تعذر الاتصال بالشبكة. تحقق من اتصال الإنترنت وحاول مجدداً.'
    case 'auth/operation-not-allowed':
      return 'تسجيل الدخول بالبريد الإلكتروني وكلمة المرور غير مفعّل بعد في Firebase Authentication لمشروع sino-drama.'
    default:
      return error instanceof Error ? error.message : 'تعذر تسجيل الدخول. حاول مرة أخرى.'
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
