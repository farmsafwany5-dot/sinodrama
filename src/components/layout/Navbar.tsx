import { useEffect, useRef, useState } from 'react'
import {
  Bookmark,
  Compass,
  Home,
  Menu,
  Search,
  Settings,
  Trophy,
  X,
} from 'lucide-react'
import { ADMIN_TAP_COUNT, ADMIN_TAP_WINDOW_MS } from '../../config/admin'
import { useApp } from '../../context/AppContext'
import type { PageRoute } from '../../types'
import { AdminAuthModal } from '../admin/AdminAuthModal'

const DESKTOP_LINKS: Array<{ route: PageRoute; label: string; icon: typeof Home }> = [
  { route: 'home', label: 'الرئيسية', icon: Home },
  { route: 'explore', label: 'الأقسام', icon: Compass },
  { route: 'ranking', label: 'التقييمات', icon: Trophy },
  { route: 'library', label: 'قائمتي', icon: Bookmark },
  { route: 'settings', label: 'الإعدادات', icon: Settings },
]

export function Navbar() {
  const {
    nav,
    navigate,
    addSearchHistory,
    setDrawerOpen,
    viewerUser,
    openViewerAuthModal,
    adminMode,
    signInAdmin,
    notify,
  } = useApp()
  const [scrolled, setScrolled] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [quickQuery, setQuickQuery] = useState('')
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const tapCountRef = useRef(0)
  const lastTapRef = useRef(0)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const handleLogoClick = () => {
    const now = Date.now()
    if (now - lastTapRef.current > ADMIN_TAP_WINDOW_MS) {
      tapCountRef.current = 1
    } else {
      tapCountRef.current += 1
    }
    lastTapRef.current = now

    if (tapCountRef.current >= ADMIN_TAP_COUNT) {
      tapCountRef.current = 0
      if (adminMode) {
        notify('info', 'وضع الأدمن مفعّل بالفعل')
        navigate({ route: 'settings' })
      } else {
        setAuthModalOpen(true)
      }
      return
    }

    navigate({ route: 'home' })
  }

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = quickQuery.trim()
    if (trimmed) addSearchHistory(trimmed)
    navigate({ route: 'explore', exploreQuery: trimmed || undefined })
    setSearchOpen(false)
  }

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 pt-safe transition-all duration-300 ${
          scrolled || searchOpen
            ? 'border-b border-white/10 bg-[#0d0d12]/95 shadow-xl shadow-black/50 backdrop-blur-md'
            : 'bg-gradient-to-b from-[#0b0b0f]/95 via-[#0b0b0f]/60 to-transparent'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-10">
          {/* Menu + Brand Logo */}
          <div className={`flex shrink-0 items-center gap-2 ${searchOpen ? 'hidden sm:flex' : 'flex'}`}>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="فتح القائمة الجانبية"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#15151d]/80 text-white transition hover:border-[#e50914] hover:bg-[#e50914]/15"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={handleLogoClick}
              className="group flex shrink-0 items-center gap-2 text-right select-none"
            >
              <img
                src="/icon.png"
                alt="شعار سينو دراما"
                className="h-9 w-9 rounded-xl border border-white/10 object-cover shadow-lg shadow-black/50 transition group-hover:scale-105"
              />
              <div className="leading-none">
                <span className="block text-base font-black tracking-tight text-white">
                  سينو <span className="text-[#e50914]">دراما</span>
                </span>
                <span className="block text-[10px] font-medium text-[#a3a3b5]">ASIAN DRAMA</span>
              </div>
            </button>
          </div>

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

          {/* Right/Left Actions: Search + Avatar/Login */}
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
                    placeholder="ابحث عن دراما أو ممثل..."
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
              <>
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="البحث السريع"
                  className="flex h-9 items-center gap-2 rounded-full border border-white/10 bg-[#15151d]/80 px-3 text-xs font-semibold text-[#a3a3b5] backdrop-blur-md transition hover:border-white/25 hover:text-white sm:px-4"
                >
                  <Search className="h-4 w-4 text-white/90" />
                  <span className="hidden sm:inline">بحث سريع...</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    const closedAt =
                      (window as Window & { __sinoPlayerClosedAt?: number }).__sinoPlayerClosedAt ?? 0
                    if (Date.now() - closedAt < 450) {
                      e.preventDefault()
                      e.stopPropagation()
                      return
                    }
                    if (viewerUser) {
                      setDrawerOpen(true)
                    } else {
                      openViewerAuthModal('سجّل الدخول أو أنشئ حساباً لحفظ قائمتك وتفاعلاتك.')
                    }
                  }}
                  aria-label={viewerUser ? 'حسابي' : 'تسجيل الدخول'}
                  className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-[#15151d] text-xs font-black text-white transition hover:border-[#f5b301]"
                >
                  {viewerUser?.photoURL ? (
                    <img
                      src={viewerUser.photoURL}
                      alt={viewerUser.displayName || 'المستخدم'}
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : viewerUser ? (
                    <span className="text-[#f5b301]">
                      {(viewerUser.displayName || viewerUser.email || 'م').slice(0, 1).toUpperCase()}
                    </span>
                  ) : (
                    <span className="text-[10px] font-extrabold text-[#f5b301]">دخول</span>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      <AdminAuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSignIn={signInAdmin}
      />
    </>
  )
}
