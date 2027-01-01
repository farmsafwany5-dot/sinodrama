import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Trash2, X } from 'lucide-react'

export interface ConfirmDialogState {
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'danger' | 'warning' | 'default'
}

interface ConfirmDialogProps {
  dialog: ConfirmDialogState | null
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({ dialog, onConfirm, onCancel }: ConfirmDialogProps) {
  useEffect(() => {
    if (!dialog) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dialog, onCancel])

  const tone = dialog?.tone ?? 'danger'
  const iconWrap =
    tone === 'danger'
      ? 'bg-[#e50914]/15 text-[#e50914]'
      : tone === 'warning'
        ? 'bg-[#f5b301]/15 text-[#f5b301]'
        : 'bg-sky-500/15 text-sky-400'
  const confirmBtn =
    tone === 'danger'
      ? 'bg-[#e50914] text-white hover:bg-[#ff1f2b] shadow-lg shadow-[#e50914]/35'
      : tone === 'warning'
        ? 'bg-[#f5b301] text-[#0b0b0f] hover:bg-[#ffcf4a]'
        : 'bg-sky-500 text-[#0b0b0f] hover:bg-sky-400'

  return (
    <AnimatePresence>
      {dialog && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          aria-describedby="confirm-dialog-desc"
          className="fixed inset-0 z-[90] flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onCancel}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full max-w-sm overflow-hidden rounded-3xl border border-white/12 bg-[#15151d] p-5 text-right shadow-2xl shadow-black/70"
          >
            <button
              type="button"
              onClick={onCancel}
              aria-label="إغلاق"
              className="absolute left-3.5 top-3.5 rounded-full bg-white/6 p-1.5 text-[#a3a3b5] transition hover:bg-white/15 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-start gap-3.5">
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${iconWrap}`}>
                {tone === 'danger' ? (
                  <Trash2 className="h-5 w-5" />
                ) : (
                  <AlertTriangle className="h-5 w-5" />
                )}
              </span>
              <div className="min-w-0 flex-1 pl-6">
                <h3 id="confirm-dialog-title" className="text-base font-extrabold text-white">
                  {dialog.title}
                </h3>
                <p
                  id="confirm-dialog-desc"
                  className="mt-1.5 text-xs leading-relaxed text-[#a3a3b5]"
                >
                  {dialog.message}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-full bg-white/8 px-4 py-2 text-xs font-bold text-[#d4d4e0] transition hover:bg-white/15 hover:text-white"
              >
                {dialog.cancelLabel || 'إلغاء'}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`rounded-full px-5 py-2 text-xs font-extrabold transition ${confirmBtn}`}
              >
                {dialog.confirmLabel || 'تأكيد'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
