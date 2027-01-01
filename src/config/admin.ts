/**
 * إعدادات فتح نافذة تسجيل دخول الأدمن (Firebase Authentication — Email/Password).
 *
 * ملاحظة اختيارية:
 * إذا أردت تقييد تسجيل الدخول ببريد أدمن معيّن على مستوى الواجهة أيضاً (إضافةً لقواعد Firestore)،
 * اضبط متغير البيئة `VITE_ADMIN_EMAIL` في ملف `.env` (مثال: `VITE_ADMIN_EMAIL=admin@example.com`).
 */
const envAdminEmail = (import.meta.env.VITE_ADMIN_EMAIL as string | undefined)
  ?.trim()
  .toLowerCase()

export const ADMIN_ALLOWED_EMAIL = envAdminEmail || ''
export const ADMIN_TAP_COUNT = 5
export const ADMIN_TAP_WINDOW_MS = 2500
