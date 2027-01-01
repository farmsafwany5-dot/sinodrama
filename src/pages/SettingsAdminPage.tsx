import { useRef, useState } from 'react'
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  CloudUpload,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Sliders,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react'
import { DramaFormModal } from '../components/admin/DramaFormModal'
import { SmartImage } from '../components/common/SmartImage'
import { useApp } from '../context/AppContext'
import {
  exportAsJson,
  exportDramasAsCsv,
  parseImportedCsv,
  parseImportedJson,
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

export function SettingsAdminPage() {
  const {
    dramas,
    settings,
    firestoreStatus,
    firestoreError,
    addDrama,
    updateDrama,
    deleteDrama,
    syncLocalDramasToFirestore,
    refreshDramasFromFirestore,
    updateSettings,
    clearWatchHistory,
    resetSeedData,
    buildBackup,
    importBackup,
    mergeDramas,
    clearTmdbCache,
    notify,
    confirm,
  } = useApp()

  const [modalOpen, setModalOpen] = useState(false)
  const [editingDrama, setEditingDrama] = useState<Drama | null>(null)
  const [tmdbDraft, setTmdbDraft] = useState(settings.tmdbApiKey)
  const [showTmdbKey, setShowTmdbKey] = useState(false)
  const [tmdbTesting, setTmdbTesting] = useState(false)
  const [tmdbStatus, setTmdbStatus] = useState<TmdbConnectionTestResult | null>(null)
  const [firestoreBusy, setFirestoreBusy] = useState<'upload' | 'refresh' | null>(null)
  const jsonInputRef = useRef<HTMLInputElement>(null)
  const csvInputRef = useRef<HTMLInputElement>(null)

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

  const detectedKeyType = detectTmdbKeyType(tmdbDraft)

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
    <main className="mx-auto min-h-screen max-w-[1200px] space-y-6 px-4 pb-28 pt-24 sm:px-6 lg:px-10">
      <div>
        <h1 className="text-2xl font-black text-white sm:text-3xl">الإعدادات وإدارة المحتوى</h1>
        <p className="mt-1 text-sm text-[#a3a3b5]">
          تحكّم في المسلسلات والحلقات عبر Firestore، النسخ الاحتياطية، إعدادات المشغل، ومفتاح TMDB API
        </p>
      </div>

      {/* Firebase Firestore Sync */}
      <section className="rounded-3xl border border-white/8 bg-[#15151d] p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
            {firestoreStatus === 'error' ? (
              <CloudOff className="h-5 w-5 text-rose-400" />
            ) : (
              <Cloud className="h-5 w-5 text-amber-400" />
            )}
            مزامنة قاعدة البيانات (Firebase Firestore)
          </h2>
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
          <code dir="ltr" className="rounded bg-[#0b0b0f] px-1.5 py-0.5 font-mono text-[11px] text-[#f5b301]">
            dramas
          </code>{' '}
          وتُحفظ تلقائياً عند الإضافة أو التعديل أو الحذف. أما{' '}
          <strong className="text-white">إعدادات المشغل، الترجمة، المفضلة، التقييمات، وسجل التوقف</strong>{' '}
          فتبقى محفوظة لكل مستخدم داخل <code dir="ltr" className="font-mono text-[11px] text-[#d4d4e0]">localStorage</code>.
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
              className="shrink-0 rounded-lg bg-rose-500/20 px-3 py-1.5 text-[11px] font-bold text-rose-100 transition hover:bg-rose-500/30"
            >
              فتح قواعد Firestore
            </a>
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2.5">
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
                : `رفع جميع المسلسلات الحالية إلى Firestore (${dramas.length})`}
            </span>
          </button>

          <button
            type="button"
            disabled={firestoreBusy !== null}
            onClick={() => void handleRefreshFromFirestore()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/8 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/15 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${firestoreBusy === 'refresh' ? 'animate-spin' : ''}`} />
            <span>{firestoreBusy === 'refresh' ? 'جارٍ التحديث...' : 'تحديث الآن من Firestore'}</span>
          </button>
        </div>
      </section>

      {/* Player & User Preferences */}
      <section className="rounded-3xl border border-white/8 bg-[#15151d] p-5 sm:p-6">
        <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-white">
          <Sliders className="h-5 w-5 text-[#e50914]" />
          إعدادات التشغيل والحساب المحلي
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs">
            <span className="font-bold text-[#d4d4e0]">اسم العرض في التعليقات</span>
            <input
              type="text"
              value={settings.userName}
              onChange={(e) => updateSettings({ userName: e.target.value })}
              className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-white focus:border-[#e50914] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="font-bold text-[#d4d4e0]">الجودة الافتراضية لروابط HLS</span>
            <select
              value={settings.defaultQuality}
              onChange={(e) =>
                updateSettings({
                  defaultQuality: e.target.value as typeof settings.defaultQuality,
                })
              }
              className="w-full rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-white focus:border-[#e50914] focus:outline-none"
            >
              <option value="auto">تلقائي (مُوصى به)</option>
              <option value="1080p">1080p HD</option>
              <option value="720p">720p</option>
              <option value="480p">480p</option>
              <option value="360p">360p</option>
            </select>
          </label>
        </div>

        <div className="mt-4 space-y-3 border-t border-white/8 pt-4">
          <label className="flex cursor-pointer items-center justify-between text-sm font-semibold text-[#d4d4e0]">
            <div>
              <p className="font-bold text-white">التشغيل التلقائي للحلقة التالية</p>
              <p className="text-xs text-[#6b6b80]">
                يبدأ عد تنازلي لمدة 5 ثوانٍ لتشغيل الحلقة التالية فور انتهاء الحلقة الحالية
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.autoPlayNext}
              onChange={(e) => updateSettings({ autoPlayNext: e.target.checked })}
              className="h-5 w-5 accent-[#e50914]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between text-sm font-semibold text-[#d4d4e0]">
            <div>
              <p className="font-bold text-white">تخطي المقدمة تلقائياً</p>
              <p className="text-xs text-[#6b6b80]">
                يتجاوز ثواني المقدمة المحددة لكل مسلسل دون الحاجة للضغط على الزر
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.skipIntroAuto}
              onChange={(e) => updateSettings({ skipIntroAuto: e.target.checked })}
              className="h-5 w-5 accent-[#f5b301]"
            />
          </label>
        </div>
      </section>

      {/* TMDB API Key & Cache */}
      <section className="rounded-3xl border border-white/8 bg-[#15151d] p-5 sm:p-6">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
            <KeyRound className="h-5 w-5 text-[#f5b301]" />
            مفتاح TMDB API (اختياري)
          </h2>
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
          يدعم التطبيق تلقائياً كلاً من{' '}
          <strong className="text-white">API Key (v3)</strong> القصير و{' '}
          <strong className="text-white">Read Access Token (v4)</strong> الطويل. ألصق المفتاح ثم
          اضغط <strong className="text-[#f5b301]">«اختبار الاتصال وحفظ»</strong> للتأكد من عمله.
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

        {/* Inline TMDB Connection Test Result */}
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

      {/* Backup / Export / Import */}
      <section className="rounded-3xl border border-white/8 bg-[#15151d] p-5 sm:p-6">
        <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-white">
          <Database className="h-5 w-5 text-sky-400" />
          النسخ الاحتياطي وتبادل البيانات (JSON / CSV)
        </h2>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => {
              exportAsJson(buildBackup())
              notify('success', 'تم تصدير النسخة الاحتياطية JSON')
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
                title: 'مسح سجل المشاهدة؟',
                message: 'سيتم حذف جميع نقاط التوقف في قائمة «أكمل المشاهدة» وسجل المشاهدة نهائياً.',
                confirmLabel: 'مسح السجل',
                tone: 'danger',
              })
              if (ok) clearWatchHistory()
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/15 px-4 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/25"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>مسح سجل المشاهدة</span>
          </button>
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

      {/* Content Management CRUD */}
      <section className="rounded-3xl border border-white/8 bg-[#15151d] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-white">
              إدارة المسلسلات والحلقات ({dramas.length})
            </h2>
            <p className="text-xs text-[#a3a3b5]">
              أضف مسلسلات جديدة أو عدّل روابط السيرفرات والترجمة العربية بكل سهولة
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
                <h3 className="truncate text-sm font-extrabold text-white">{d.titleAr}</h3>
                <p className="truncate text-[11px] text-[#a3a3b5]">
                  {d.titleEn} · {d.year} · {STATUS_LABELS[d.status]} · {d.episodes.length} حلقة متاحة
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
                      message: 'سيتم حذف هذا المسلسل وحلقاته من قاعدة بيانات Firestore ومن جهازك نهائياً.',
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

      {modalOpen && (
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
    </main>
  )
}
