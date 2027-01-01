import { useMemo, useState } from 'react'
import { CalendarRange } from 'lucide-react'
import { DramaCard } from '../components/common/DramaCard'
import { useApp } from '../context/AppContext'
import { SEASON_LABELS } from '../types'
import type { DramaSeason } from '../types'
import { getDramaSeason } from '../utils/dramaMeta'

const SEASON_LIST: Array<{ id: 'all' | DramaSeason; label: string }> = [
  { id: 'all', label: 'كل المواسم' },
  { id: 'winter', label: SEASON_LABELS.winter },
  { id: 'spring', label: SEASON_LABELS.spring },
  { id: 'summer', label: SEASON_LABELS.summer },
  { id: 'fall', label: SEASON_LABELS.fall },
]

export function SeasonsPage() {
  const { dramas } = useApp()

  const years = useMemo(
    () => Array.from(new Set(dramas.map((d) => d.year))).sort((a, b) => b - a),
    [dramas],
  )
  const [selectedYear, setSelectedYear] = useState<number | 'all'>('all')
  const [selectedSeason, setSelectedSeason] = useState<'all' | DramaSeason>('all')

  const filtered = useMemo(() => {
    return dramas
      .filter((d) => {
        if (selectedYear !== 'all' && d.year !== selectedYear) return false
        if (selectedSeason !== 'all' && getDramaSeason(d) !== selectedSeason) return false
        return true
      })
      .sort((a, b) => b.year - a.year || b.rating - a.rating)
  }, [dramas, selectedSeason, selectedYear])

  return (
    <main className="mx-auto min-h-screen max-w-[1440px] px-4 pb-28 pt-24 sm:px-6 lg:px-10">
      <div className="mb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f5b301]/30 bg-[#f5b301]/10 px-3 py-1 text-xs font-extrabold text-[#f5b301]">
          <CalendarRange className="h-3.5 w-3.5" />
          مكتبة المواسم الآسيوية
        </span>
        <h1 className="mt-2.5 text-2xl font-black text-white sm:text-3xl">المواسم</h1>
        <p className="mt-1 text-sm text-[#a3a3b5]">
          استعرض أعمال الدراما الآسيوية حسب سنة الإنتاج وموسم العرض (شتاء، ربيع، صيف، خريف)
        </p>
      </div>

      {/* Year Filter */}
      <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedYear('all')}
          className={`shrink-0 rounded-full px-4 py-2 text-xs font-extrabold transition ${
            selectedYear === 'all'
              ? 'bg-[#e50914] text-white'
              : 'border border-white/8 bg-[#15151d] text-[#a3a3b5] hover:text-white'
          }`}
        >
          جميع السنوات
        </button>
        {years.map((year) => (
          <button
            key={year}
            type="button"
            onClick={() => setSelectedYear(year)}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-extrabold tabular-nums transition ${
              selectedYear === year
                ? 'bg-[#e50914] text-white'
                : 'border border-white/8 bg-[#15151d] text-[#a3a3b5] hover:text-white'
            }`}
          >
            {year}
          </button>
        ))}
      </div>

      {/* Season Filter */}
      <div className="no-scrollbar mb-7 flex gap-2 overflow-x-auto pb-1">
        {SEASON_LIST.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSelectedSeason(s.id)}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-extrabold transition ${
              selectedSeason === s.id
                ? 'bg-[#f5b301] text-[#0b0b0f]'
                : 'border border-white/8 bg-[#15151d] text-[#a3a3b5] hover:text-white'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-white/8 bg-[#15151d] py-16 text-center">
          <CalendarRange className="mx-auto mb-3 h-10 w-10 text-[#6b6b80]" />
          <p className="text-sm font-bold text-white">لا توجد أعمال مطابقة لهذا الموسم</p>
          <p className="mt-1 text-xs text-[#a3a3b5]">جرّب اختيار سنة أو موسم آخر.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {filtered.map((drama) => (
            <DramaCard key={drama.id} drama={drama} />
          ))}
        </div>
      )}
    </main>
  )
}
