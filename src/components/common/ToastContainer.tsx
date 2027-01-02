import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { useApp } from '../../context/AppContext'

const ICON_MAP = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
  warning: AlertTriangle,
}

const COLOR_MAP = {
  success: 'text-emerald-400',
  error: 'text-rose-400',
  info: 'text-sky-400',
  warning: 'text-[#f5b301]',
}

export function ToastContainer() {
  const { toasts, dismissToast, isPlayerOpen } = useApp()

  return (
    <div
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-3 z-[10050] flex flex-col items-center gap-2 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 ${
        isPlayerOpen
          ? 'top-[max(calc(env(safe-area-inset-top,0px)+5.75rem),5.75rem)] sm:top-[max(calc(env(safe-area-inset-top,0px)+4.25rem),4.25rem)]'
          : 'top-0 pt-[max(env(safe-area-inset-top,0px),0.75rem)]'
      }`}
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const Icon = ICON_MAP[toast.type]
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.15 }}
              className="pointer-events-auto flex w-full max-w-md items-start gap-2.5 rounded-2xl border border-white/15 bg-black/85 px-4 py-2.5 text-white shadow-2xl shadow-black/70 backdrop-blur-md"
            >
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${COLOR_MAP[toast.type]}`} />
              <div className="min-w-0 flex-1 text-right">
                <p className="text-xs font-bold text-white sm:text-sm">{toast.title}</p>
                {toast.description && (
                  <p className="mt-0.5 text-[11px] text-white/80">{toast.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  dismissToast(toast.id)
                }}
                className="rounded-lg p-1 text-white/65 transition hover:bg-white/10 hover:text-white"
                aria-label="إغلاق الإشعار"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
