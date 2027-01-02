import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  Bell,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  Cloud,
  CloudOff,
  CloudUpload,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  User as UserIcon,
  X,
  XCircle,
} from 'lucide-react'
import { DramaFormModal } from '../components/admin/DramaFormModal'
import { SmartImage } from '../components/common/SmartImage'
import { useApp } from '../context/AppContext'
import { fetchAppStats, getMeasurementId } from '../services/analytics'
import type { AppUsageStats } from '../services/analytics'
import { enablePushNotifications, getSavedFcmToken } from '../services/notifications'
import { formatNumber } from '../utils/format'
import {
  exportAsJson,
  exportDramasAsCsv,
  exportPersonalAsJson,
  parseImportedCsv,
  parseImportedJson,
  parseImportedPersonalJson,
} from '../services/exportImport'
import { firebaseConfig } from '../services/firebase'
import {
  detectTmdbKeyType,
  normalizeTmdbKey,
  testTmdbConnection,
} from '../services/tmdb'
import type { TmdbConnectionTestResult } from '../services/tmdb'
import { STATUS_LABELS } from '../types'
import type { Drama } from '../types'

type InfoDialogKey = 'about' | 'privacy' | 'contact' | null

const INFO_CONTENT: Record<
  Exclude<InfoDialogKey, null>,
  { title: string; paragraphs: string[] }
> = {
  about: {
    title: 'من نحن — سينو دراما',
    paragraphs: [
      '«سينو دراما» هو تطبيق عربي حديث مصمّم خصيصاً لعشّاق الدراما الآسيوية والصينية (C-Drama) بواجهة كاملة من اليمين إلى اليسار (RTL) وتجربة مشاهدة سريعة على الهاتف والكمبيوتر.',
      'يتيح لك التطبيق متابعة المسلسلات الرومانسية والتاريخية والفانتازيا والدراما القصيرة، مع حفظ قائمتك ومفضلتك وتقييماتك ونقطة التوقف في كل حلقة عبر حسابك أو جهازك.',
    ],
  },
  privacy: {
    title: 'سياسة الخصوصية',
    paragraphs: [
      'تُحفظ تفضيلاتك الشخصية محلياً داخل متصفحك، وعند تسجيل الدخول تُزامَن قائمتك ومفضلتك وآخر مشاهداتك وتعليقاتك وإعجاباتك بشكل آمن مع حسابك عبر Firebase Firestore.',
      'يمكنك في أي وقت تصدير نسخة من بياناتك الشخصية أو مسح سجل المشاهدة بالكامل من صفحة الإعدادات.',
      'عند تشغيل روابط خارجية أو مقاطع فيديو مضمّنة (مثل YouTube أو السيرفرات الخارجية)، قد تطبق تلك المنصات سياسات الخصوصية الخاصة بها.',
    ],
  },
  contact: {
    title: 'اتصل بنا',
    paragraphs: [
      'يسعدنا تلقي اقتراحاتك حول المسلسلات الجديدة أو الإبلاغ عن أي رابط معطّل أو مشكلة في المشغل والترجمة العربية.',
      'يمكنك التواصل معنا عبر صفحة المشروع أو البريد الإلكتروني المخصّص للدعم من داخل قناتنا الرسمية.',
      'نعمل باستمرار على تحسين تجربة المشاهدة وإضافة أحدث أعمال الدراما الآسيوية أولاً بأول.',
    ],
  },
}

export function SettingsAdminPage() {
  const {
    dramas,
    userStates,
    watchProgress,
    settings,
    firestoreStatus,
    firestoreError,
    viewerUser,
    openViewerAuthModal,
    signOutViewer,
    adminMode,
    adminUser,
    signOutAdmin,
    navigate,
    addDrama,
    updateDrama,
    deleteDrama,
    syncLocalDramasToFirestore,
    refreshDramasFromFirestore,
    updateSettings,
    clearWatchHistory,
    resetSeedData,
    buildBackup,
    buildPersonalBackup,
    importBackup,
    importPersonalBackup,
    mergeDramas,
    clearTmdbCache,
    notify,
    confirm,
  } = useApp()

  const [modalOpen, setModalOpen] = useState(false)
  const [editingDrama, setEditingDrama] = useState<Drama | null>(null)
  const [infoDialog, setInfoDialog] = useState<InfoDialogKey>(null)
  const [tmdbDraft, setTmdbDraft] = useState(settings.tmdbApiKey)
  const [showTmdbKey, setShowTmdbKey] = useState(false)
  const [tmdbTesting, setTmdbTesting] = useState(false)
  const [tmdbStatus, setTmdbStatus] = useState<TmdbConnectionTestResult | null>(null)
  const [firestoreBusy, setFirestoreBusy] = useState<'upload' | 'refresh' | null>(null)
  const [pushBusy, setPushBusy] = useState(false)
  const [pushEnabled, setPushEnabled] = useState(() => Boolean(getSavedFcmToken()))
  const [appStats, setAppStats] = useState<AppUsageStats | null>(null)
  const [appStatsLoading, setAppStatsLoading] = useState(false)
  const hasMeasurementId = Boolean(getMeasurementId())

  const handleRefreshAppStats = async () => {
    setAppStatsLoading(true)
    const stats = await fetchAppStats()
    setAppStats(stats)
    setAppStatsLoading(false)
  }

  useEffect(() => {
    if (!adminMode || !adminUser) return
    let cancelled = false
    void fetchAppStats().then((stats) => {
      if (!cancelled) setAppStats(stats)
    })
    return () => {
      cancelled = true
    }
  }, [adminMode, adminUser])

  const handleEnablePush = async () => {
    setPushBusy(true)
    const result = await enablePushNotifications((title, body) => {
      notify('info', title, body)
    })
    setPushBusy(false)
    if (result.ok) {
      setPushEnabled(true)
      notify('success', result.message)
    } else {
      notify('warning', 'تنبيه الإشعارات', result.message)
    }
  }

  const personalJsonInputRef = useRef<HTMLInputElement>(null)
  const jsonInputRef = useRef<HTMLInputElement>(null)
  const csvInputRef = useRef<HTMLInputElement>(null)

  const personalStats = useMemo(() => {
    let liked = 0
    let watching = 0
    let completed = 0
    for (const state of Object.values(userStates)) {
      if (state.liked) liked += 1
      if (state.status === 'watching') watching += 1
      if (state.status === 'completed') completed += 1
    }
    return {
      liked,
      watching,
      completed,
      historyCount: Object.keys(watchProgress).length,
    }
  }, [userStates, watchProgress])

  const detectedKeyType = detectTmdbKeyType(tmdbDraft)

  const handleUploadAllToFirestore = async () => {
    setFirestoreBusy('upload')
    try {
      await syncLocalDramasToFirestore()
    } finally {
      setFirestoreBusy(null)
    }
  }

  const handleRefreshFromFirestore = async () => {
    setFirestoreBusy('refresh')
    try {
      await refreshDramasFromFirestore()
    } finally {
      setFirestoreBusy(null)
    }
  }

  const handleTestAndSaveTmdb = async () => {
    const normalized = normalizeTmdbKey(tmdbDraft)
    if (!normalized) {
      updateSettings({ tmdbApiKey: '' })
      setTmdbStatus({
        ok: false,
        keyType: 'empty',
        message: 'يرجى لصق مفتاح API Key (v3) أو Read Access Token (v4) أولاً.',
      })
      return
    }

    setTmdbTesting(true)
    setTmdbStatus(null)
    const result = await testTmdbConnection(normalized)
    setTmdbTesting(false)
    setTmdbStatus(result)

    if (result.ok) {
      setTmdbDraft(normalized)
      updateSettings({ tmdbApiKey: normalized })
      notify('success', 'نجح الاتصال بـ TMDB وتم حفظ المفتاح ✅')
    } else {
      notify('error', 'فشل التحقق من مفتاح TMDB ❌', result.message)
    }
  }

  const handleImportPersonalJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const backup = parseImportedPersonalJson(text)
      importPersonalBackup(backup)
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'فشل استيراد ملف النسخة الشخصية')
    } finally {
      e.target.value = ''
    }
  }

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const backup = parseImportedJson(text)
      importBackup(backup)
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'فشل استيراد ملف JSON')
    } finally {
      e.target.value = ''
    }
  }

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const parsed = parseImportedCsv(text)
      mergeDramas(parsed)
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'فشل استيراد ملف CSV')
    } finally {
      e.target.value = ''
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-[1200px] space-y-5 overflow-x-hidden px-4 pb-28 pt-24 sm:space-y-6 sm:px-6 lg:px-10">
      <div>
        <h1 className="text-2xl font-black text-white sm:text-3xl">الإعدادات</h1>
        <p className="mt-1 text-sm text-[#a3a3b5]">
          خصّص تجربة المشاهدة، احفظ مفضلتك الشخصية، وتعرّف على معلومات التطبيق
        </p>
      </div>

      {/* ================================================================= */}
      {/* 1. REGULAR USER SETTINGS (visible to everyone)                    */}
      {/* ================================================================= */}

      {/* Viewer Account & Cloud Sync */}
      <section className="rounded-3xl border border-white/8 bg-[#15151d] p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            {viewerUser?.photoURL ? (
              <img
                src={viewerUser.photoURL}
                alt={viewerUser.displayName || 'المستخدم'}
                className="h-14 w-14 shrink-0 rounded-full border-2 border-[#f5b301]/60 object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-white/15 bg-gradient-to-br from-[#e50914] to-[#7a0a12] text-lg font-black text-white">
                {viewerUser ? (
                  (viewerUser.displayName || viewerUser.email || 'م').slice(0, 1).toUpperCase()
                ) : (
                  <UserIcon className="h-6 w-6" />
                )}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-extrabold text-white">
                  {viewerUser
                    ? viewerUser.displayName || viewerUser.email?.split('@')[0] || 'حسابي'
                    : 'حساب المشاهد'}
                </h2>
                {viewerUser && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    مزامَن سحابياً
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-[#a3a3b5]">
                {viewerUser
                  ? viewerUser.email || 'يتم حفظ قائمتك ومفضلتك وتعليقاتك وإعجاباتك عبر Firestore.'
                  : 'سجّل الدخول بالبريد الإلكتروني أو Google لحفظ قائمتك ومفضلتك وآخر مشاهداتك وتعليقاتك.'}
              </p>
            </div>
          </div>

          {viewerUser ? (
            <button
              type="button"
              onClick={() => void signOutViewer()}
              className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-white/8 px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-rose-500/80 sm:w-auto"
            >
              <LogOut className="h-4 w-4" />
              <span>تسجيل الخروج</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                openViewerAuthModal(
                  'سجّل الدخول أو أنشئ حساباً لحفظ قائمتك ومفضلتك وتعليقاتك في Firestore.',
                )
              }
              className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#e50914] px-5 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-[#e50914]/30 transition hover:bg-[#ff1f2b] sm:w-auto"
            >
              <LogIn className="h-4 w-4" />
              <span>تسجيل الدخول / إنشاء حساب</span>
            </button>
          )}
        </div>
      </section>

      {/* Player & Display Preferences */}
      <section className="rounded-3xl border border-white/8 bg-[#15151d] p-4 sm:p-6">
        <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-white">
          <Sliders className="h-5 w-5 shrink-0 text-[#e50914]" />
          <span>إعدادات المشغل والحساب المحلي</span>
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs">
            <span className="block font-bold text-[#d4d4e0]">اسم العرض في التعليقات</span>
            <input
              type="text"
              value={settings.userName}
              onChange={(e) => updateSettings({ userName: e.target.value })}
              placeholder="مثال: عاشق الدراما الصينية"
              className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-sm text-white placeholder:text-[#6b6b80] focus:border-[#e50914] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="block font-bold text-[#d4d4e0]">الجودة الافتراضية لروابط HLS</span>
            <select
              value={settings.defaultQuality}
              onChange={(e) =>
                updateSettings({
                  defaultQuality: e.target.value as typeof settings.defaultQuality,
                })
              }
              className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-sm text-white focus:border-[#e50914] focus:outline-none"
            >
              <option value="auto">تلقائي (موصى به)</option>
              <option value="1080p">1080p HD</option>
              <option value="720p">720p</option>
              <option value="480p">480p</option>
              <option value="360p">360p</option>
            </select>
          </label>
        </div>

        <div className="mt-4 max-w-2xl space-y-2.5 border-t border-white/8 pt-4">
          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-white/6 bg-[#0b0b0f]/55 px-4 py-3 text-sm font-semibold text-[#d4d4e0] transition hover:border-white/15">
            <div className="min-w-0 flex-1">
              <p className="font-bold text-white">التشغيل التلقائي للحلقة التالية</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#6b6b80]">
                يبدأ عد تنازلي لمدة 5 ثوانٍ لتشغيل الحلقة التالية فور انتهاء الحلقة الحالية
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.autoPlayNext}
              onChange={(e) => updateSettings({ autoPlayNext: e.target.checked })}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className="relative h-6 w-11 shrink-0 rounded-full bg-white/15 transition-colors after:absolute after:right-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-[#e50914] peer-checked:after:-translate-x-5"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-white/6 bg-[#0b0b0f]/55 px-4 py-3 text-sm font-semibold text-[#d4d4e0] transition hover:border-white/15">
            <div className="min-w-0 flex-1">
              <p className="font-bold text-white">تخطي المقدمة تلقائياً</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#6b6b80]">
                يتجاوز ثواني المقدمة المحددة لكل مسلسل دون الحاجة للضغط على الزر
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.skipIntroAuto}
              onChange={(e) => updateSettings({ skipIntroAuto: e.target.checked })}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className="relative h-6 w-11 shrink-0 rounded-full bg-white/15 transition-colors after:absolute after:right-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-[#f5b301] peer-checked:after:-translate-x-5"
            />
          </label>
        </div>
      </section>

      {/* Push Notifications (FCM) */}
      <section className="rounded-3xl border border-white/8 bg-[#15151d] p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f5b301]/15 text-[#f5b301]">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">إشعارات الحلقات الجديدة (FCM)</h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[#a3a3b5]">
                {pushEnabled
                  ? 'تم تفعيل الإشعارات لهذا الجهاز عبر Firebase Cloud Messaging.'
                  : 'استلم تنبيهاً فور نزول الحلقات الجديدة أو المسلسلات المضافة.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={pushBusy}
            onClick={() => void handleEnablePush()}
            className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition disabled:opacity-60 ${
              pushEnabled
                ? 'border border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                : 'bg-[#f5b301] text-[#0b0b0f] hover:bg-[#ffcf4a]'
            }`}
          >
            {pushBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />}
            <span>{pushEnabled ? 'مفعّلة ✅' : 'تفعيل الإشعارات'}</span>
          </button>
        </div>
      </section>

      {/* Personal Library & Backup */}
      <section className="rounded-3xl border border-white/8 bg-[#15151d] p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
            <Bookmark className="h-5 w-5 shrink-0 text-[#f5b301]" />
            <span>المفضلة والنسخ الاحتياطي الشخصي</span>
          </h2>
          <button
            type="button"
            onClick={() => navigate({ route: 'library' })}
            className="inline-flex items-center gap-1 rounded-full bg-white/8 px-3 py-1.5 text-xs font-bold text-[#d4d4e0] transition hover:bg-white/15 hover:text-white"
          >
            <span>فتح مفضلاتي</span>
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-2xl border border-white/6 bg-[#0b0b0f]/75 px-3 py-2.5 text-center">
            <p className="text-lg font-black text-white sm:text-xl">{personalStats.liked}</p>
            <p className="text-[11px] font-semibold text-[#a3a3b5]">الإعجابات</p>
          </div>
          <div className="rounded-2xl border border-white/6 bg-[#0b0b0f]/75 px-3 py-2.5 text-center">
            <p className="text-lg font-black text-white sm:text-xl">{personalStats.watching}</p>
            <p className="text-[11px] font-semibold text-[#a3a3b5]">أتابع حالياً</p>
          </div>
          <div className="rounded-2xl border border-white/6 bg-[#0b0b0f]/75 px-3 py-2.5 text-center">
            <p className="text-lg font-black text-white sm:text-xl">{personalStats.completed}</p>
            <p className="text-[11px] font-semibold text-[#a3a3b5]">مكتمل</p>
          </div>
        </div>

        <p className="mb-3 text-xs leading-relaxed text-[#a3a3b5]">
          احفظ نسخة احتياطية من مفضلتك وتقييماتك وسجل مشاهدتك وإعدادات المشغل لنقلها إلى جهاز آخر أو استعادتها لاحقاً.
        </p>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              exportPersonalAsJson(buildPersonalBackup())
              notify('success', 'تم تصدير نسختك الشخصية بنجاح')
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500/15 px-4 py-3 text-xs font-bold text-sky-300 transition hover:bg-sky-500/25"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>تصدير بياناتي الشخصية</span>
          </button>
          <button
            type="button"
            onClick={() => personalJsonInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/8 px-4 py-3 text-xs font-bold text-white transition hover:bg-white/15"
          >
            <Upload className="h-4 w-4 shrink-0" />
            <span>استيراد بياناتي الشخصية</span>
          </button>
          <input
            ref={personalJsonInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleImportPersonalJson}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-4">
          <span className="text-xs text-[#6b6b80]">
            عدد المسلسلات في سجل المشاهدة: {personalStats.historyCount}
          </span>
          <button
            type="button"
            disabled={personalStats.historyCount === 0}
            onClick={async () => {
              const ok = await confirm({
                title: 'مسح سجل المشاهدة؟',
                message: 'سيتم حذف جميع نقاط التوقف في قائمة «أكمل المشاهدة» وسجل المشاهدة نهائياً.',
                confirmLabel: 'مسح السجل',
                tone: 'danger',
              })
              if (ok) clearWatchHistory()
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/15 px-4 py-2 text-xs font-bold text-rose-300 transition hover:bg-rose-500/25 disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>مسح سجل المشاهدة</span>
          </button>
        </div>
      </section>

      {/* Basic Info Links & TMDB Attribution */}
      <section className="rounded-3xl border border-white/8 bg-[#15151d] p-4 sm:p-6">
        <h2 className="mb-3 flex items-center gap-2 text-base font-extrabold text-white">
          <Info className="h-5 w-5 shrink-0 text-sky-400" />
          <span>معلومات التطبيق</span>
        </h2>

        <div className="divide-y divide-white/6 overflow-hidden rounded-2xl border border-white/8 bg-[#0b0b0f]/60">
          <button
            type="button"
            onClick={() => setInfoDialog('about')}
            className="flex w-full items-center justify-between px-4 py-3.5 text-right text-sm font-bold text-[#d4d4e0] transition hover:bg-white/5 hover:text-white"
          >
            <span className="flex items-center gap-2.5">
              <Info className="h-4 w-4 text-[#f5b301]" />
              من نحن
            </span>
            <ChevronLeft className="h-4 w-4 text-[#6b6b80]" />
          </button>
          <button
            type="button"
            onClick={() => setInfoDialog('privacy')}
            className="flex w-full items-center justify-between px-4 py-3.5 text-right text-sm font-bold text-[#d4d4e0] transition hover:bg-white/5 hover:text-white"
          >
            <span className="flex items-center gap-2.5">
              <Shield className="h-4 w-4 text-emerald-400" />
              سياسة الخصوصية
            </span>
            <ChevronLeft className="h-4 w-4 text-[#6b6b80]" />
          </button>
          <button
            type="button"
            onClick={() => setInfoDialog('contact')}
            className="flex w-full items-center justify-between px-4 py-3.5 text-right text-sm font-bold text-[#d4d4e0] transition hover:bg-white/5 hover:text-white"
          >
            <span className="flex items-center gap-2.5">
              <Mail className="h-4 w-4 text-sky-400" />
              اتصل بنا
            </span>
            <ChevronLeft className="h-4 w-4 text-[#6b6b80]" />
          </button>
        </div>

        {/* Official TMDB Attribution Notice */}
        <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-white/8 bg-[#0b0b0f]/75 p-3.5 sm:flex-row sm:items-center sm:gap-3">
          <span
            dir="ltr"
            className="inline-flex w-fit shrink-0 items-center rounded-lg bg-gradient-to-r from-[#90cea1] to-[#01b4e4] px-2.5 py-1 font-mono text-[11px] font-black tracking-wider text-[#0d253f]"
          >
            TMDB
          </span>
          <p className="text-[11px] leading-relaxed text-[#a3a3b5]">
            يستخدم هذا التطبيق بيانات وصور واجهة برمجة التطبيقات <strong className="text-white">TMDB API</strong>، لكنه غير معتمد أو مصادق عليه من قبل TMDB.
          </p>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 2. HIDDEN ADMIN PANEL (Firebase Auth Email/Password)              */}
      {/* ================================================================= */}
      {adminMode && adminUser && (
        <div className="space-y-5 rounded-[2rem] border border-[#f5b301]/35 bg-[#f5b301]/[0.03] p-3.5 sm:space-y-6 sm:p-5">
          {/* Admin Header Banner + Sign Out Button */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f5b301]/25 bg-[#15151d] px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f5b301]/15 text-[#f5b301]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-black text-white sm:text-base">
                  لوحة الإدارة (وضع الأدمن)
                </h2>
                <p dir="ltr" className="truncate text-right font-mono text-[11px] text-[#a3a3b5]">
                  {adminUser.email || 'Firebase Admin'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOutAdmin()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-500/15 px-4 py-2 text-xs font-extrabold text-rose-300 transition hover:bg-rose-500 hover:text-white sm:w-auto"
            >
              <LogOut className="h-4 w-4" />
              <span>تسجيل خروج</span>
            </button>
          </div>

          {/* SDK Integrations Status & App Stats (Admin Mode only) */}
          <section className="rounded-3xl border border-white/8 bg-[#15151d] p-4 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
                <Activity className="h-5 w-5 text-sky-400" />
                <span>إحصائيات التطبيق والتحليلات (SDKs)</span>
              </h3>
              <button
                type="button"
                disabled={appStatsLoading}
                onClick={() => void handleRefreshAppStats()}
                className="inline-flex items-center gap-1 rounded-xl border border-white/12 bg-white/6 px-3 py-1.5 text-[11px] font-bold text-[#d4d4e0] transition hover:bg-white/12 hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${appStatsLoading ? 'animate-spin' : ''}`} />
                <span>تحديث العدادات</span>
              </button>
            </div>

            <div className="mb-3 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-2xl border border-sky-500/25 bg-sky-500/8 p-3.5">
                <p className="text-[11px] font-bold text-sky-300">إجمالي الزيارات</p>
                <p className="mt-1 text-2xl font-black text-white tabular-nums">
                  {appStats ? formatNumber(appStats.totalVisits) : '—'}
                </p>
                <p className="mt-0.5 text-[10px] text-[#a3a3b5]">stats/app · totalVisits</p>
              </div>
              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-3.5">
                <p className="text-[11px] font-bold text-emerald-300">تثبيتات PWA</p>
                <p className="mt-1 text-2xl font-black text-white tabular-nums">
                  {appStats ? formatNumber(appStats.totalInstalls) : '—'}
                </p>
                <p className="mt-0.5 text-[10px] text-[#a3a3b5]">stats/app · totalInstalls</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
              <div className="rounded-2xl border border-white/8 bg-[#0b0b0f]/75 p-3">
                <p className="font-bold text-white">Firebase Analytics</p>
                <p className="mt-1 text-[11px] text-[#a3a3b5]">
                  {hasMeasurementId
                    ? 'مفعّل (app_visit · pwa_open_installed · pwa_installed)'
                    : 'بانتظار ضبط VITE_FIREBASE_MEASUREMENT_ID لتسجيل أحداث GA4'}
                </p>
              </div>
              <div className="rounded-2xl border border-white/8 bg-[#0b0b0f]/75 p-3">
                <p className="font-bold text-white">Crashlytics</p>
                <p className="mt-1 text-[11px] text-[#a3a3b5]">
                  ErrorBoundary + رصد أعطال Android جاهز
                </p>
              </div>
            </div>
          </section>

          {/* Firebase Firestore Sync */}
          <section className="rounded-3xl border border-white/8 bg-[#15151d] p-4 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
                {firestoreStatus === 'error' ? (
                  <CloudOff className="h-5 w-5 text-rose-400" />
                ) : (
                  <Cloud className="h-5 w-5 text-amber-400" />
                )}
                <span>مزامنة قاعدة البيانات (Firebase Firestore)</span>
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  dir="ltr"
                  className="rounded-full border border-white/10 bg-[#0b0b0f] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#d4d4e0]"
                >
                  {firebaseConfig.projectId}
                </span>
                {firestoreStatus === 'connected' && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    متصل ومزامَن ✅
                  </span>
                )}
                {firestoreStatus === 'connecting' && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    جارٍ الاتصال...
                  </span>
                )}
                {firestoreStatus === 'empty' && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                    المجموعة فارغة
                  </span>
                )}
                {firestoreStatus === 'error' && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-bold text-rose-300">
                    <XCircle className="h-3.5 w-3.5" />
                    خطأ في الاتصال ⚠️
                  </span>
                )}
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[#a3a3b5]">
              تُقرأ <strong className="text-white">المسلسلات والحلقات</strong> لحظياً من مجموعة{' '}
              <code
                dir="ltr"
                className="rounded bg-[#0b0b0f] px-1.5 py-0.5 font-mono text-[11px] text-[#f5b301]"
              >
                dramas
              </code>{' '}
              وتُحفظ تلقائياً عند الإضافة أو التعديل أو الحذف.
            </p>

            {firestoreError && (
              <div
                role="alert"
                className="mt-3 flex flex-col gap-2 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-3 text-xs font-bold text-rose-200 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2">
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span className="leading-relaxed">{firestoreError}</span>
                </div>
                <a
                  href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/rules?utm_source=antigravity`}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 rounded-lg bg-rose-500/20 px-3 py-1.5 text-center text-[11px] font-bold text-rose-100 transition hover:bg-rose-500/30"
                >
                  فتح قواعد Firestore
                </a>
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                disabled={firestoreBusy !== null || dramas.length === 0}
                onClick={() => void handleUploadAllToFirestore()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#f5b301] px-4 py-2.5 text-xs font-extrabold text-[#0b0b0f] transition hover:bg-[#ffcf4a] disabled:opacity-60"
              >
                {firestoreBusy === 'upload' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CloudUpload className="h-4 w-4" />
                )}
                <span>
                  {firestoreBusy === 'upload'
                    ? 'جارٍ الرفع...'
                    : `رفع جميع المسلسلات الحالية (${dramas.length})`}
                </span>
              </button>

              <button
                type="button"
                disabled={firestoreBusy !== null}
                onClick={() => void handleRefreshFromFirestore()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/8 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/15 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 ${firestoreBusy === 'refresh' ? 'animate-spin' : ''}`}
                />
                <span>
                  {firestoreBusy === 'refresh' ? 'جارٍ التحديث...' : 'تحديث الآن من Firestore'}
                </span>
              </button>
            </div>
          </section>

          {/* TMDB API Key & Cache */}
          <section className="rounded-3xl border border-white/8 bg-[#15151d] p-4 sm:p-6">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
                <KeyRound className="h-5 w-5 text-[#f5b301]" />
                <span>مفتاح TMDB API</span>
              </h3>
              <div className="flex items-center gap-2">
                {detectedKeyType !== 'empty' && (
                  <span className="rounded-full border border-[#f5b301]/30 bg-[#f5b301]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#f5b301]">
                    {detectedKeyType === 'v4' ? 'Read Access Token (v4)' : 'API Key (v3)'}
                  </span>
                )}
                {settings.tmdbApiKey && (
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    محفوظ
                  </span>
                )}
              </div>
            </div>
            <p className="mb-3 text-xs leading-relaxed text-[#a3a3b5]">
              يدعم تلقائياً كلاً من <strong className="text-white">API Key (v3)</strong> و{' '}
              <strong className="text-white">Read Access Token (v4)</strong>. ألصق المفتاح ثم اضغط{' '}
              <strong className="text-[#f5b301]">«اختبار الاتصال وحفظ»</strong>.
            </p>

            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <input
                  type={showTmdbKey ? 'text' : 'password'}
                  dir="ltr"
                  value={tmdbDraft}
                  onChange={(e) => {
                    setTmdbDraft(e.target.value)
                    setTmdbStatus(null)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void handleTestAndSaveTmdb()
                    }
                  }}
                  placeholder="ألصق API Key (v3) أو Read Access Token (v4)..."
                  className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] py-2.5 pr-3 pl-10 text-left font-mono text-xs text-white placeholder:text-right placeholder:font-sans placeholder:text-[#6b6b80] focus:border-[#f5b301] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowTmdbKey((v) => !v)}
                  aria-label={showTmdbKey ? 'إخفاء المفتاح' : 'إظهار المفتاح'}
                  className="absolute left-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#a3a3b5] hover:bg-white/10 hover:text-white"
                >
                  {showTmdbKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <button
                type="button"
                disabled={tmdbTesting}
                onClick={() => void handleTestAndSaveTmdb()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#f5b301] px-4 py-2.5 text-xs font-extrabold text-[#0b0b0f] transition hover:bg-[#ffcf4a] disabled:opacity-60"
              >
                {tmdbTesting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>{tmdbTesting ? 'جارٍ الاختبار...' : 'اختبار الاتصال وحفظ'}</span>
              </button>
            </div>

            {tmdbStatus && (
              <div
                role="status"
                className={`mt-3 flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-xs font-bold ${
                  tmdbStatus.ok
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                }`}
              >
                {tmdbStatus.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                )}
                <span className="leading-relaxed">
                  {tmdbStatus.ok ? '✅ ' : '❌ '}
                  {tmdbStatus.message}
                </span>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void clearTmdbCache()}
                className="rounded-xl bg-white/8 px-3.5 py-2 text-xs font-bold text-[#d4d4e0] transition hover:bg-white/15 hover:text-white"
              >
                مسح ذاكرة Cache
              </button>
              {settings.tmdbApiKey && (
                <button
                  type="button"
                  onClick={() => {
                    setTmdbDraft('')
                    updateSettings({ tmdbApiKey: '' })
                    setTmdbStatus(null)
                    notify('info', 'تم حذف مفتاح TMDB المحفوظ')
                  }}
                  className="rounded-xl bg-rose-500/12 px-3.5 py-2 text-xs font-bold text-rose-300 transition hover:bg-rose-500/20"
                >
                  إزالة المفتاح
                </button>
              )}
            </div>
          </section>

          {/* Full Site Backup / Export / Import (Admin Only) */}
          <section className="rounded-3xl border border-white/8 bg-[#15151d] p-4 sm:p-6">
            <h3 className="mb-4 flex items-center gap-2 text-base font-extrabold text-white">
              <Database className="h-5 w-5 text-sky-400" />
              <span>تصدير واستيراد بيانات الموقع (JSON / CSV)</span>
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <button
                type="button"
                onClick={() => {
                  exportAsJson(buildBackup())
                  notify('success', 'تم تصدير النسخة الكاملة للموقع JSON')
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500/15 px-4 py-3 text-xs font-bold text-sky-300 transition hover:bg-sky-500/25"
              >
                <Download className="h-4 w-4" />
                <span>تصدير كامل (JSON)</span>
              </button>
              <button
                type="button"
                onClick={() => jsonInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/8 px-4 py-3 text-xs font-bold text-white transition hover:bg-white/15"
              >
                <Upload className="h-4 w-4" />
                <span>استيراد (JSON)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  exportDramasAsCsv(dramas)
                  notify('success', 'تم تصدير جدول المسلسلات CSV')
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500/15 px-4 py-3 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/25"
              >
                <Download className="h-4 w-4" />
                <span>تصدير الجدول (CSV)</span>
              </button>
              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/8 px-4 py-3 text-xs font-bold text-white transition hover:bg-white/15"
              >
                <Upload className="h-4 w-4" />
                <span>استيراد (CSV)</span>
              </button>
              <input
                ref={jsonInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleImportJson}
              />
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={handleImportCsv}
              />
            </div>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-white/8 pt-4">
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirm({
                    title: 'استعادة البيانات الافتراضية؟',
                    message:
                      'سيؤدي ذلك إلى إعادة المسلسلات التجريبية الافتراضية وإعدادات البداية. يُنصح بتصدير نسخة JSON أولاً.',
                    confirmLabel: 'استعادة',
                    tone: 'warning',
                  })
                  if (ok) resetSeedData()
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/8 px-4 py-2 text-xs font-bold text-[#d4d4e0] hover:bg-white/15"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>استعادة البيانات الافتراضية</span>
              </button>
            </div>
          </section>

          {/* Content Management CRUD (Admin Only) */}
          <section className="rounded-3xl border border-white/8 bg-[#15151d] p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-white">
                  إدارة المسلسلات والحلقات ({dramas.length})
                </h3>
                <p className="text-xs text-[#a3a3b5]">
                  أضف مسلسلات جديدة أو عدّل روابط السيرفرات والترجمة العربية
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingDrama(null)
                  setModalOpen(true)
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#e50914] px-5 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-[#e50914]/30 hover:bg-[#ff1f2b]"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة مسلسل</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {dramas.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center gap-3 rounded-2xl border border-white/6 bg-[#0b0b0f]/75 p-3"
                >
                  <div className="h-16 w-11 shrink-0 overflow-hidden rounded-lg">
                    <SmartImage
                      src={d.poster}
                      alt={d.titleAr}
                      fallbackTitle={d.titleAr}
                      aspectClass="h-full w-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="truncate text-sm font-extrabold text-white">{d.titleAr}</h4>
                    <p className="truncate text-[11px] text-[#a3a3b5]">
                      {d.titleEn} · {d.year} · {STATUS_LABELS[d.status]} · {d.episodes.length} حلقة
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDrama(d)
                        setModalOpen(true)
                      }}
                      aria-label={`تعديل ${d.titleAr}`}
                      className="rounded-xl bg-white/8 p-2 text-white transition hover:bg-[#f5b301] hover:text-[#0b0b0f]"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirm({
                          title: `حذف «${d.titleAr}»؟`,
                          message:
                            'سيتم حذف هذا المسلسل وحلقاته من قاعدة بيانات Firestore ومن جهازك نهائياً.',
                          confirmLabel: 'حذف المسلسل',
                          tone: 'danger',
                        })
                        if (ok) deleteDrama(d.id)
                      }}
                      aria-label={`حذف ${d.titleAr}`}
                      className="rounded-xl bg-rose-500/15 p-2 text-rose-400 transition hover:bg-rose-500 hover:text-white"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Drama Form Modal (Admin Only) */}
      {adminMode && modalOpen && (
        <DramaFormModal
          initialDrama={editingDrama}
          onClose={() => {
            setModalOpen(false)
            setEditingDrama(null)
          }}
          onSave={(saved) => {
            if (editingDrama) updateDrama(saved)
            else addDrama(saved)
          }}
        />
      )}

      {/* Public Info Dialog (About / Privacy / Contact) */}
      {infoDialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="info-dialog-title"
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={() => setInfoDialog(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-white/12 bg-[#15151d] p-5 shadow-2xl shadow-black/70 sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id="info-dialog-title" className="text-base font-black text-white">
                {INFO_CONTENT[infoDialog].title}
              </h2>
              <button
                type="button"
                onClick={() => setInfoDialog(null)}
                aria-label="إغلاق"
                className="rounded-xl p-1.5 text-[#a3a3b5] transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs leading-7 text-[#d4d4e0] sm:text-sm">
              {INFO_CONTENT[infoDialog].paragraphs.map((text, idx) => (
                <p key={idx}>{text}</p>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setInfoDialog(null)}
              className="mt-5 w-full rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
            >
              حسناً
            </button>
          </div>
        </div>
      )}
    </main>
  )
}
