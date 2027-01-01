import { useEffect, useState } from 'react'
import { Bookmark, Compass, Home, Play, Search, Settings, Trophy, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import type { PageRoute } from '../../types'

const DESKTOP_LINKS: Array<{ route: PageRoute; label: string; icon: typeof Home }> = [
  { route: 'home', label: 'الرئيسية', icon: Home },
  { route: 'explore', label: 'التصنيفات', icon: Compass },
  { route: 'ranking', label: 'توب التقييمات', icon: Trophy },
  { route: 'library', label: 'مفضلاتي', icon: Bookmark },
  { route: 'settings', label: 'الإعدادات', icon: Settings },
]

export function Navbar() {
  const { nav, navigate, addSearchHistory } = useApp()
  const [scrolled, setScrolled] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [quickQuery, setQuickQuery] = useState('')

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = quickQuery.trim()
    if (trimmed) addSearchHistory(trimmed)
    navigate({ route: 'explore', exploreQuery: trimmed || undefined })
    setSearchOpen(false)
  }

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 pt-safe transition-all duration-300 ${
        scrolled || searchOpen
          ? 'glass-panel border-b border-white/8 shadow-xl shadow-black/40'
          : 'bg-gradient-to-b from-[#0b0b0f]/90 via-[#0b0b0f]/45 to-transparent'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        {/* Brand Logo */}
        <button
          type="button"
          onClick={() => navigate({ route: 'home' })}
          className={`group flex shrink-0 items-center gap-2 text-right ${searchOpen ? 'hidden sm:flex' : 'flex'}`}
        >
          <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-[#e50914] shadow-lg shadow-[#e50914]/35 transition group-hover:scale-105">
            <Play className="h-4 w-4 fill-white text-white mr-[-2px]" />
            <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0b0b0f] bg-[#f5b301]" />
          </span>
          <div className="leading-none">
            <span className="block text-base font-black tracking-tight text-white">
              سينو <span className="text-[#e50914]">دراما</span>
            </span>
            <span className="block text-[10px] font-medium text-[#a3a3b5]">C-DRAMA HUB</span>
          </div>
        </button>

        {/* Desktop Nav Links */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="التنقل الرئيسي">
          {DESKTOP_LINKS.map((item) => {
            const active =
              nav.route === item.route || (nav.route === 'details' && item.route === 'home')
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => navigate({ route: item.route })}
                className={`relative rounded-full px-4 py-2 text-sm font-bold transition ${
                  active ? 'text-white' : 'text-[#a3a3b5] hover:bg-white/5 hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-4 bottom-1 h-0.5 rounded-full bg-[#e50914]" />
                )}
              </button>
            )
          })}
        </nav>

        {/* Quick Search */}
        <div className={`flex items-center gap-2 ${searchOpen ? 'flex-1 sm:flex-initial' : ''}`}>
          {searchOpen ? (
            <form onSubmit={submitSearch} className="flex w-full items-center gap-2 sm:w-auto">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a3a3b5]" />
                <input
                  type="search"
                  autoFocus
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder="ابحث عن مسلسل أو ممثل..."
                  className="h-9 w-full rounded-full border border-white/15 bg-[#15151d] pr-9 pl-3 text-xs text-white placeholder:text-[#6b6b80] focus:border-[#e50914] focus:outline-none sm:w-64"
                />
              </div>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="إغلاق البحث"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/8 text-white/80 hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="البحث السريع"
              className="flex h-9 items-center gap-2 rounded-full border border-white/10 bg-[#15151d]/80 px-3 text-xs font-semibold text-[#a3a3b5] backdrop-blur-md transition hover:border-white/25 hover:text-white sm:px-4"
            >
              <Search className="h-4 w-4 text-white/90" />
              <span className="hidden sm:inline">بحث سريع...</span>
            </button>
          )}
        </div>
      </div>
    </header>
  )
}
