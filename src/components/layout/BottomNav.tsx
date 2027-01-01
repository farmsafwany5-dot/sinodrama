import { Bookmark, Compass, Home, Settings, Trophy } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import type { PageRoute } from '../../types'

const MOBILE_TABS: Array<{ route: PageRoute; label: string; icon: typeof Home }> = [
  { route: 'home', label: 'الرئيسية', icon: Home },
  { route: 'explore', label: 'التصنيفات', icon: Compass },
  { route: 'ranking', label: 'التوب', icon: Trophy },
  { route: 'library', label: 'مفضلاتي', icon: Bookmark },
  { route: 'settings', label: 'الإعدادات', icon: Settings },
]

export function BottomNav() {
  const { nav, navigate } = useApp()

  return (
    <nav
      aria-label="شريط التنقل السفلي"
      className="glass-panel fixed inset-x-0 bottom-0 z-50 border-t border-white/10 pb-safe md:hidden"
    >
      <div className="grid h-16 grid-cols-5 items-center px-1">
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon
          const active =
            nav.route === tab.route || (nav.route === 'details' && tab.route === 'home')
          return (
            <button
              key={tab.route}
              type="button"
              onClick={() => navigate({ route: tab.route })}
              className={`relative flex flex-col items-center justify-center gap-1 py-1.5 text-[10px] font-bold transition ${
                active ? 'text-[#e50914]' : 'text-[#a3a3b5] hover:text-white'
              }`}
            >
              {active && (
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[#e50914]" />
              )}
              <Icon className={`h-5 w-5 transition ${active ? 'scale-110' : ''}`} />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
