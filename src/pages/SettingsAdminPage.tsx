import { useRef, useState } from 'react'
import {
  Database,
  Download,
  Edit3,
  KeyRound,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
  Upload,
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
import { STATUS_LABELS } from '../types'
import type { Drama } from '../types'

export function SettingsAdminPage() {
  const {
    dramas,
    settings,
    addDrama,
    updateDrama,
    deleteDrama,
    updateSettings,
    clearWatchHistory,
    resetSeedData,
    buildBackup,
    importBackup,
    mergeDramas,
    clearTmdbCache,
    notify,
  } = useApp()

  const [modalOpen, setModalOpen] = useState(false)
  const [editingDrama, setEditingDrama] = useState<Drama | null>(null)
  const jsonInputRef = useRef<HTMLInputElement>(null)
  const csvInputRef = useRef<HTMLInputElement>(null)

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
    <main className="mx-auto min-h-screen max-w-[1200px] space-y-6 px-4 pb-24 pt-24 sm:px-6 lg:px-10">
      <div>
        <h1 className="text-2xl font-black text-white sm:text-3xl">الإعدادات وإدارة المحتوى</h1>
        <p className="mt-1 text-sm text-[#a3a3b5]">
          تحكّم في المسلسلات والحلقات، النسخ الاحتياطية، إعدادات المشغل، ومفتاح TMDB API
        </p>
      </div>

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
        <h2 className="mb-3 flex items-center gap-2 text-base font-extrabold text-white">
          <KeyRound className="h-5 w-5 text-[#f5b301]" />
          مفتاح TMDB API (اختياري)
        </h2>
        <p className="mb-3 text-xs text-[#a3a3b5]">
          أدخل مفتاح TMDB لجلب البوسترات والقصص تلقائياً عند إضافة مسلسل جديد. تُحفَظ النتائج محلياً في IndexedDB لتسريع الأداء.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="password"
            value={settings.tmdbApiKey}
            onChange={(e) => updateSettings({ tmdbApiKey: e.target.value })}
            placeholder="أدخل مفتاح TMDB v3 API Key..."
            className="flex-1 rounded-xl border border-white/12 bg-[#0b0b0f] px-3 py-2.5 text-xs text-white placeholder:text-[#6b6b80] focus:border-[#f5b301] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void clearTmdbCache()}
            className="rounded-xl bg-white/8 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/15"
          >
            مسح ذاكرة Cache
          </button>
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
            onClick={clearWatchHistory}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/15 px-4 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/25"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>مسح سجل المشاهدة</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.confirm('هل تريد استعادة البيانات التجريبية الافتراضية؟')) {
                resetSeedData()
              }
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
              <div className="flex items-center gap-1.5">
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
                  onClick={() => {
                    if (window.confirm(`هل أنت متأكد من حذف «${d.titleAr}»؟`)) {
                      deleteDrama(d.id)
                    }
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
