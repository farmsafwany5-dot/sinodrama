import { useEffect, useState } from 'react'
import { Download, Play, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('sinodrama_pwa_banner_dismissed') === '1'
    } catch {
      return false
    }
  })

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setDeferredPrompt(null)
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const handleInstall = async () => {
    if (!deferredPrompt) return
    await deferredPrompt.prompt()
    const choice = await deferredPrompt.userChoice
    if (choice.outcome === 'accepted') {
      setDeferredPrompt(null)
    }
  }

  const handleDismiss = () => {
    setDismissed(true)
    try {
      sessionStorage.setItem('sinodrama_pwa_banner_dismissed', '1')
    } catch {
      // ignore
    }
  }

  return (
    <AnimatePresence>
      {deferredPrompt && !dismissed && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          className="fixed inset-x-3 bottom-20 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-white/15 bg-[#15151d]/95 p-3 shadow-2xl shadow-black/70 backdrop-blur-xl md:bottom-6 md:left-6 md:right-auto"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e50914] shadow-md shadow-[#e50914]/35">
            <Play className="h-4 w-4 fill-white text-white mr-[-2px]" />
          </span>
          <div className="min-w-0 flex-1 text-right">
            <p className="truncate text-xs font-extrabold text-white">ثبّت تطبيق سينو دراما</p>
            <p className="truncate text-[10px] text-[#a3a3b5]">
              افتحه كتطبيق سريع بملء الشاشة على هاتفك
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleInstall()}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#e50914] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#ff1f2b]"
          >
            <Download className="h-3 w-3" />
            <span>تثبيت</span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="إخفاء"
            className="rounded-lg p-1 text-[#a3a3b5] hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
