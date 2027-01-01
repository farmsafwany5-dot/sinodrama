import { useEffect } from 'react'
import {
  Bookmark,
  CalendarDays,
  CalendarRange,
  Clock,
  Download,
  Flame,
  Globe,
  Heart,
  Home,
  LogIn,
  LogOut,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Star,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import type { NavigationState } from '../../context/AppContext'

interface DrawerItem {
  id: string
  label: string
  icon: typeof Home
  nav: NavigationState
  isActive: (current: NavigationState) => boolean
  badge?: string
  dividerAfter?: boolean
}

const DRAWER_ITEMS: DrawerItem[] = [
  {
    id: 'home',
    label: 'القائمة الرئيسية',
    icon: Home,
    nav: { route: 'home' },
    isActive: (c) => c.route === 'home',
  },
  {
    id: 'seasons',
    label: 'المواسم',
    icon: CalendarRange,
    nav: { route: 'seasons' },
    isActive: (c) => c.route === 'seasons',
  },
  {
    id: 'ranking-global',
    label: 'التقييم العالمي',
    icon: Globe,
    nav: { route: 'ranking', rankingMode: 'global' },
    isActive: (c) => c.route === 'ranking' && (c.rankingMode ?? 'global') === 'global',
  },
  {
    id: 'ranking-arab',
    label: 'التقييم العربي',
    icon: Star,
    nav: { route: 'ranking', rankingMode: 'arab' },
    isActive: (c) => c.route === 'ranking' && c.rankingMode === 'arab',
  },
  {
    id: 'top-characters',
    label: 'أفضل الشخصيات',
    icon: Users,
    nav: { route: 'characters' },
    isActive: (c) => c.route === 'characters' || c.route === 'character',
    dividerAfter: true,
  },
  {
    id: 'my-list',
    label: 'قائمتي',
    icon: Bookmark,
    nav: { route: 'library', libraryTab: 'watchlist' },
    isActive: (c) =>
      c.route === 'library' &&
      (c.libraryTab === 'watchlist' || c.libraryTab === 'watching' || c.libraryTab === 'completed'),
  },
  {
    id: 'custom-section',
    label: 'القسم المخصص',
    icon: SlidersHorizontal,
    nav: { route: 'explore', exploreSort: 'latest' },
    isActive: (c) => c.route === 'explore' && c.exploreSort !== 'views',
  },
  {
    id: 'favorites',
    label: 'دراماتي المفضلة',
    icon: Heart,
    nav: { route: 'library', libraryTab: 'liked' },
    isActive: (c) => c.route === 'library' && c.libraryTab === 'liked',
  },
  {
    id: 'history',
    label: 'آخر المشاهدات',
    icon: Clock,
    nav: { route: 'library', libraryTab: 'history' },
    isActive: (c) => c.route === 'library' && c.libraryTab === 'history',
  },
  {
    id: 'downloads',
    label: 'تحميلاتي',
    icon: Download,
    nav: { route: 'downloads' },
    isActive: (c) => c.route === 'downloads',
    dividerAfter: true,
  },
  {
    id: 'popular',
    label: 'الأعمال الأكثر شعبية',
    icon: Flame,
    nav: { route: 'explore', exploreSort: 'views' },
    isActive: (c) => c.route === 'explore' && c.exploreSort === 'views',
  },
  {
    id: 'recommendations',
    label: 'التوصيات',
    icon: Sparkles,
    nav: { route: 'recommendations' },
    isActive: (c) => c.route === 'recommendations',
  },
  {
    id: 'schedule',
    label: 'مواعيد نزول الحلقات',
    icon: CalendarDays,
    nav: { route: 'schedule' },
    isActive: (c) => c.route === 'schedule',
    dividerAfter: true,
  },
  {
    id: 'settings',
    label: 'الإعدادات',
    icon: Settings,
    nav: { route: 'settings' },
    isActive: (c) => c.route === 'settings',
  },
]

export function SideDrawer() {
  const {
    drawerOpen,
    setDrawerOpen,
    nav,
    navigate,
    viewerUser,
    settings,
    openViewerAuthModal,
    signOutViewer,
  } = useApp()

  useEffect(() => {
    if (!drawerOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [drawerOpen, setDrawerOpen])

  if (!drawerOpen) return null

  const displayName =
    viewerUser?.displayName?.trim() ||
    settings.userName.trim() ||
    viewerUser?.email?.split('@')[0] ||
    'ضيف سينو دراما'

  return (
    <div
      className="fixed inset-0 z-[80] flex bg-black/70 backdrop-blur-sm"
      onClick={() => setDrawerOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="القائمة الجانبية"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-[82vw] max-w-[310px] flex-col border-l border-white/10 bg-[#0f0f16] shadow-2xl shadow-black/80"
      >
        {/* Top User Profile Header (Anime Slayer style) */}
        <div className="relative overflow-hidden border-b border-white/8 bg-gradient-to-bl from-[#e50914]/25 via-[#15151d] to-[#0f0f16] p-5 pt-safe">
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="إغلاق القائمة"
            className="absolute left-3 top-3 rounded-xl bg-white/8 p-1.5 text-[#d4d4e0] transition hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-3 pl-8">
            {viewerUser?.photoURL ? (
              <img
                src={viewerUser.photoURL}
                alt={displayName}
                className="h-14 w-14 shrink-0 rounded-full border-2 border-[#f5b301]/60 object-cover shadow-lg"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-white/15 bg-gradient-to-br from-[#e50914] to-[#7a0a12] text-lg font-black text-white shadow-lg">
                {viewerUser ? (
                  displayName.slice(0, 1).toUpperCase()
                ) : (
                  <UserIcon className="h-6 w-6" />
                )}
              </div>
            )}

            <div className="min-w-0">
              <p className="truncate text-sm font-black text-white">{displayName}</p>
              <p
                dir={viewerUser?.email ? 'ltr' : 'rtl'}
                className={`truncate text-[11px] text-[#a3a3b5] ${viewerUser?.email ? 'text-right font-mono' : ''}`}
              >
                {viewerUser ? viewerUser.email || 'حساب موثّق' : 'تتصفح كزائر حالياً'}
              </p>
            </div>
          </div>

          <div className="mt-4">
            {viewerUser ? (
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false)
                  void signOutViewer()
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-xs font-extrabold text-white transition hover:bg-rose-500/80"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>تسجيل الخروج</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false)
                  openViewerAuthModal('سجّل الدخول أو أنشئ حساباً لمزامنة قائمتك ومشاهداتك وتعليقاتك.')
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#e50914] px-3 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-[#e50914]/30 transition hover:bg-[#ff1f2b]"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>تسجيل الدخول / إنشاء حساب</span>
              </button>
            )}
          </div>
        </div>

        {/* Anime Slayer-inspired Navigation Items */}
        <nav className="no-scrollbar flex-1 overflow-y-auto px-3 py-3" aria-label="أقسام التطبيق">
          {DRAWER_ITEMS.map((item) => {
            const Icon = item.icon
            const active = item.isActive(nav)
            return (
              <div key={item.id}>
                <button
                  type="button"
                  onClick={() => navigate(item.nav)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right text-sm font-bold transition ${
                    active
                      ? 'bg-[#e50914]/15 text-white ring-1 ring-[#e50914]/40'
                      : 'text-[#c9c9da] hover:bg-white/6 hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${active ? 'text-[#e50914]' : 'text-[#8b8ba1]'}`}
                  />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.badge && (
                    <span className="rounded-full bg-[#f5b301]/15 px-2 py-0.5 text-[10px] font-bold text-[#f5b301]">
                      {item.badge}
                    </span>
                  )}
                </button>
                {item.dividerAfter && <div className="my-2 border-t border-white/8" />}
              </div>
            )
          })}
        </nav>

        <div className="border-t border-white/6 px-4 py-3 text-center text-[10px] font-semibold text-[#6b6b80]">
          سينو دراما — الدراما الآسيوية بالعربية
        </div>
      </aside>
    </div>
  )
}
