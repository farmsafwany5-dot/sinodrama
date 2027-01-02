import { useMemo, useState } from 'react'
import { CalendarDays, Clock, Play, Star } from 'lucide-react'
import { SmartImage } from '../components/common/SmartImage'
import { useApp } from '../context/AppContext'
import { STATUS_LABELS, WEEK_DAYS } from '../types'
import { getDisplayTitle, getEpisodeDuration, getReleaseDay } from '../utils/dramaMeta'
import { formatArabicWorksCount } from '../utils/format'
import { formatRatingTen } from '../utils/rating'

export function SchedulePage() {
  const { dramas, openDrama } = useApp()
  const [selectedDay, setSelectedDay] = useState<'all' | string>('all')

  const scheduled = useMemo(() => {
    // Show ongoing & upcoming dramas primarily; fall back to all if none ongoing
    const active = dramas.filter((d) => d.status === 'ongoing' || d.status === 'upcoming')
    return active.length > 0 ? active : dramas
  }, [dramas])

  const grouped = useMemo(() => {
    const map = new Map<string, typeof scheduled>()
    for (const day of WEEK_DAYS) map.set(day, [])
    for (const drama of scheduled) {
      const day = getReleaseDay(drama)
      const list = map.get(day) ?? []
      list.push(drama)
      map.set(day, list)
    }
    return map
  }, [scheduled])

  const visibleDays =
    selectedDay === 'all' ? WEEK_DAYS : WEEK_DAYS.filter((day) => day === selectedDay)

  return (
    <main className="mx-auto min-h-screen max-w-[1200px] px-4 pb-28 pt-24 sm:px-6 lg:px-10">
      <div className="mb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e50914]/35 bg-[#e50914]/10 px-3 py-1 text-xs font-extrabold text-[#ff6b72]">
          <CalendarDays className="h-3.5 w-3.5" />
          الجدول الأسبوعي
        </span>
        <h1 className="mt-2.5 text-2xl font-black text-white sm:text-3xl">مواعيد نزول الحلقات</h1>
        <p className="mt-1 text-sm text-[#a3a3b5]">
          تابع أيام عرض الحلقات الجديدة لأبرز المسلسلات المستمرة والقادمة
        </p>
      </div>

      {/* Day Pills */}
      <div className="no-scrollbar mb-7 flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedDay('all')}
          className={`shrink-0 rounded-full px-4 py-2 text-xs font-extrabold transition ${
            selectedDay === 'all'
              ? 'bg-[#e50914] text-white'
              : 'border border-white/8 bg-[#15151d] text-[#a3a3b5] hover:text-white'
          }`}
        >
          جميع الأيام
        </button>
        {WEEK_DAYS.map((day) => (
          <button
            key={day}
            type="button"
            onClick={() => setSelectedDay(day)}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-extrabold transition ${
              selectedDay === day
                ? 'bg-[#e50914] text-white'
                : 'border border-white/8 bg-[#15151d] text-[#a3a3b5] hover:text-white'
            }`}
          >
            {day}
          </button>
        ))}
      </div>

      <div className="space-y-6">
        {visibleDays.map((day) => {
          const items = grouped.get(day) ?? []
          if (selectedDay === 'all' && items.length === 0) return null
          return (
            <section key={day} className="rounded-3xl border border-white/8 bg-[#15151d] p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-black text-white">
                  <CalendarDays className="h-4 w-4 text-[#f5b301]" />
                  <span>{day}</span>
                </h2>
                <span className="rounded-full bg-white/8 px-2.5 py-0.5 text-[11px] font-bold text-[#a3a3b5]">
                  {formatArabicWorksCount(items.length)}
                </span>
              </div>

              {items.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#6b6b80]">
                  لا توجد حلقات مجدولة لهذا اليوم حالياً.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {items.map((drama) => (
                    <article
                      key={drama.id}
                      onClick={() => openDrama(drama.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && openDrama(drama.id)}
                      className="group flex cursor-pointer items-center gap-3 rounded-2xl border border-white/6 bg-[#0b0b0f]/75 p-3 transition hover:border-[#e50914]/50"
                    >
                      <div className="h-20 w-14 shrink-0 overflow-hidden rounded-xl">
                        <SmartImage
                          src={drama.poster}
                          alt={getDisplayTitle(drama)}
                          fallbackTitle={getDisplayTitle(drama)}
                          aspectClass="h-full w-full"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-extrabold text-white">
                          {getDisplayTitle(drama)}
                        </h3>
                        <p className="mt-0.5 truncate text-[11px] text-[#a3a3b5]">
                          {drama.platform} · {STATUS_LABELS[drama.status]}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[11px] font-bold">
                          <span className="inline-flex items-center gap-1 text-[#f5b301]">
                            <Star className="h-3 w-3 fill-[#f5b301]" />
                            {formatRatingTen(drama.rating)}/10
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#a3a3b5]">
                            <Clock className="h-3 w-3" />
                            {getEpisodeDuration(drama)} دقيقة
                          </span>
                        </div>
                      </div>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/8 text-white transition group-hover:bg-[#e50914]">
                        <Play className="h-3.5 w-3.5 fill-white mr-[-2px]" />
                      </span>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )
        })}
      </div>
    </main>
  )
}
