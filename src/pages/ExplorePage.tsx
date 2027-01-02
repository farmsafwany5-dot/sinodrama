import { useEffect, useMemo, useState } from 'react'
import { Filter, History, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react'
import { DramaCard } from '../components/common/DramaCard'
import { useApp } from '../context/AppContext'
import { GENRE_OPTIONS, PLATFORM_OPTIONS } from '../types'
import type { DramaStatus, SortOption } from '../types'
import { formatArabicWorksCount } from '../utils/format'

export function ExplorePage() {
  const { dramas, nav, searchHistory, addSearchHistory, clearSearchHistory } = useApp()

  const [query, setQuery] = useState(nav.exploreQuery ?? '')
  const [selectedGenre, setSelectedGenre] = useState(nav.exploreGenre ?? 'all')
  const [selectedStatus, setSelectedStatus] = useState<'all' | DramaStatus>('all')
  const [selectedYear, setSelectedYear] = useState<string>('all')
  const [selectedPlatform, setSelectedPlatform] = useState<string>('all')
  const [sortBy, setSortBy] = useState<SortOption>(nav.exploreSort ?? 'latest')
  const [filtersOpen, setFiltersOpen] = useState(true)

  useEffect(() => {
    if (nav.exploreQuery !== undefined) setQuery(nav.exploreQuery)
    if (nav.exploreGenre !== undefined) setSelectedGenre(nav.exploreGenre)
    if (nav.exploreSort !== undefined) setSortBy(nav.exploreSort)
  }, [nav.exploreGenre, nav.exploreQuery, nav.exploreSort])

  const years = useMemo(
    () => Array.from(new Set(dramas.map((d) => d.year))).sort((a, b) => b - a),
    [dramas],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = dramas.filter((d) => {
      if (q) {
        const hay = [
          d.titleAr,
          d.titleEn,
          d.originalTitle ?? '',
          String(d.year),
          d.platform,
          ...d.cast.map((c) => `${c.nameAr} ${c.nameEn}`),
          ...d.genres,
        ]
          .join(' ')
          .toLowerCase()
        if (!hay.includes(q)) return false
      }
      if (selectedGenre !== 'all' && !d.genres.includes(selectedGenre)) return false
      if (selectedStatus !== 'all' && d.status !== selectedStatus) return false
      if (selectedYear !== 'all' && String(d.year) !== selectedYear) return false
      if (selectedPlatform !== 'all' && d.platform !== selectedPlatform) return false
      return true
    })

    return list.sort((a, b) => {
      switch (sortBy) {
        case 'rating':
          return b.rating - a.rating
        case 'likes':
          return b.likesCount - a.likesCount
        case 'views':
          return b.viewsCount - a.viewsCount
        case 'latest':
        default:
          return b.year - a.year || b.createdAt.localeCompare(a.createdAt)
      }
    })
  }, [dramas, query, selectedGenre, selectedPlatform, selectedStatus, selectedYear, sortBy])

  const hasActiveFilters =
    query.trim() !== '' ||
    selectedGenre !== 'all' ||
    selectedStatus !== 'all' ||
    selectedYear !== 'all' ||
    selectedPlatform !== 'all'

  const resetFilters = () => {
    setQuery('')
    setSelectedGenre('all')
    setSelectedStatus('all')
    setSelectedYear('all')
    setSelectedPlatform('all')
    setSortBy('latest')
  }

  return (
    <main className="mx-auto min-h-screen max-w-[1440px] px-4 pb-28 pt-24 sm:px-6 lg:px-10">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-black text-white sm:text-3xl">التصنيفات والبحث</h1>
          <p className="mt-1 text-sm text-[#a3a3b5]">
            ابحث بالاسم العربي أو الإنجليزي أو الممثل أو السنة، واستخدم الفلاتر المتقدمة
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFiltersOpen((o) => !o)}
          className="inline-flex w-fit items-center gap-2 rounded-full border border-white/12 bg-[#15151d] px-4 py-2 text-xs font-bold text-white transition hover:border-[#e50914]"
        >
          <SlidersHorizontal className="h-4 w-4 text-[#e50914]" />
          <span>{filtersOpen ? 'إخفاء الفلاتر' : 'إظهار الفلاتر'}</span>
        </button>
      </div>

      {/* Live Search Bar */}
      <div className="mb-4">
        <div className="relative">
          <Search className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#a3a3b5]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onBlur={() => query.trim().length >= 2 && addSearchHistory(query)}
            placeholder="ابحث عن: ظل القمر، Xiao Zhan، 2025، Wuxia..."
            className="h-12 w-full rounded-2xl border border-white/12 bg-[#15151d] pr-12 pl-10 text-sm font-medium text-white placeholder:text-[#6b6b80] transition focus:border-[#e50914] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="مسح البحث"
              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#a3a3b5] hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Recent search chips */}
        {searchHistory.length > 0 && !query && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6b6b80]">
              <History className="h-3.5 w-3.5" />
              بحث سابق:
            </span>
            {searchHistory.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setQuery(term)}
                className="rounded-full bg-white/6 px-3 py-1 text-[11px] font-semibold text-[#d4d4e0] hover:bg-white/12"
              >
                {term}
              </button>
            ))}
            <button
              type="button"
              onClick={clearSearchHistory}
              className="text-[11px] text-[#e50914] hover:underline"
            >
              مسح
            </button>
          </div>
        )}
      </div>

      {/* Filters Panel */}
      {filtersOpen && (
        <div className="mb-6 space-y-4 rounded-2xl border border-white/8 bg-[#15151d] p-4 sm:p-5">
          {/* Genre Pills */}
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#a3a3b5]">
              <Filter className="h-3.5 w-3.5 text-[#e50914]" />
              التصنيف
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedGenre('all')}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  selectedGenre === 'all'
                    ? 'bg-[#e50914] text-white'
                    : 'bg-white/6 text-[#a3a3b5] hover:bg-white/12 hover:text-white'
                }`}
              >
                الكل
              </button>
              {GENRE_OPTIONS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setSelectedGenre(g)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    selectedGenre === g
                      ? 'bg-[#e50914] text-white'
                      : 'bg-white/6 text-[#a3a3b5] hover:bg-white/12 hover:text-white'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {/* Dropdown filters */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="space-y-1 text-xs">
              <span className="font-bold text-[#a3a3b5]">الحالة</span>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value as 'all' | DramaStatus)}
                className="w-full rounded-xl border border-white/10 bg-[#0b0b0f] px-3 py-2 font-semibold text-white focus:border-[#e50914] focus:outline-none"
              >
                <option value="all">جميع الحالات</option>
                <option value="ongoing">مستمر</option>
                <option value="completed">مكتمل</option>
                <option value="upcoming">قريباً</option>
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[#a3a3b5]">السنة</span>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0b0b0f] px-3 py-2 font-semibold text-white focus:border-[#e50914] focus:outline-none"
              >
                <option value="all">جميع السنوات</option>
                {years.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[#a3a3b5]">المنصة / الشبكة</span>
              <select
                value={selectedPlatform}
                onChange={(e) => setSelectedPlatform(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0b0b0f] px-3 py-2 font-semibold text-white focus:border-[#e50914] focus:outline-none"
              >
                <option value="all">جميع المنصات</option>
                {PLATFORM_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[#a3a3b5]">الترتيب حسب</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="w-full rounded-xl border border-white/10 bg-[#0b0b0f] px-3 py-2 font-semibold text-white focus:border-[#e50914] focus:outline-none"
              >
                <option value="latest">الأحدث</option>
                <option value="rating">الأعلى تقييماً</option>
                <option value="likes">الأكثر إعجاباً</option>
                <option value="views">الأكثر مشاهدة</option>
              </select>
            </label>
          </div>
        </div>
      )}

      {/* Results header */}
      <div className="mb-4 flex items-center justify-between text-xs font-bold text-[#a3a3b5]">
        <span>
          {filtered.length === 0 ? (
            formatArabicWorksCount(0)
          ) : (
            <>
              تم العثور على{' '}
              <strong className="text-white tabular-nums">
                {formatArabicWorksCount(filtered.length, 'genitive')}
              </strong>
            </>
          )}
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 rounded-full bg-white/8 px-3 py-1 text-white transition hover:bg-[#e50914]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>إعادة الضبط</span>
          </button>
        )}
      </div>

      {/* Results Grid */}
      {filtered.length > 0 ? (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {filtered.map((drama) => (
            <DramaCard key={drama.id} drama={drama} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-white/8 bg-[#15151d] py-16 text-center">
          <Search className="mb-3 h-10 w-10 text-[#6b6b80]" />
          <h3 className="text-base font-extrabold text-white">لا توجد نتائج مطابقة</h3>
          <p className="mt-1 max-w-sm text-xs text-[#a3a3b5]">
            جرّب البحث بكلمات مختلفة أو إزالة بعض الفلاتر لعرض جميع مسلسلات الدراما الصينية.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 rounded-full bg-[#e50914] px-5 py-2 text-xs font-bold text-white hover:bg-[#ff1f2b]"
          >
            عرض جميع المسلسلات
          </button>
        </div>
      )}
    </main>
  )
}
