import { Play } from 'lucide-react'
import { useApp } from '../../context/AppContext'

export function Footer() {
  const { navigate } = useApp()
  return (
    <footer className="mt-14 border-t border-white/6 bg-[#09090d] pb-28 pt-10 md:pb-12">
      <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-6 px-4 text-center sm:flex-row sm:px-6 sm:text-right lg:px-10">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e50914]">
            <Play className="h-4 w-4 fill-white text-white mr-[-2px]" />
          </span>
          <div>
            <p className="text-sm font-extrabold text-white">سينو دراما — SinoDrama</p>
            <p className="text-xs text-[#6b6b80]">
              تطبيق ويب تقدمي (PWA) جاهز للتحويل إلى Android APK عبر Capacitor
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-semibold text-[#a3a3b5]">
          <button
            type="button"
            onClick={() => navigate({ route: 'home' })}
            className="transition hover:text-white"
          >
            الرئيسية
          </button>
          <button
            type="button"
            onClick={() => navigate({ route: 'explore' })}
            className="transition hover:text-white"
          >
            استكشاف الدراما
          </button>
          <button
            type="button"
            onClick={() => navigate({ route: 'ranking' })}
            className="transition hover:text-white"
          >
            توب التقييمات
          </button>
          <button
            type="button"
            onClick={() => navigate({ route: 'settings' })}
            className="transition hover:text-white"
          >
            إدارة المحتوى
          </button>
        </div>
      </div>
    </footer>
  )
}
