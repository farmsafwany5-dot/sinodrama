import { useEffect, useState } from 'react'
import { Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck, X } from 'lucide-react'

interface AdminAuthModalProps {
  open: boolean
  onClose: () => void
  onSignIn: (email: string, password: string) => Promise<void>
}

export function AdminAuthModal({ open, onClose, onSignIn }: AdminAuthModalProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, open, submitting])

  if (!open) return null

  const handleClose = () => {
    if (submitting) return
    setPassword('')
    setError(null)
    setShowPassword(false)
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanEmail = email.trim()
    if (!cleanEmail || !password) {
      setError('يرجى إدخال البريد الإلكتروني وكلمة المرور.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await onSignIn(cleanEmail, password)
      setEmail('')
      setPassword('')
      setShowPassword(false)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول. حاول مرة أخرى.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-auth-title"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={handleClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl border border-[#f5b301]/30 bg-[#15151d] p-6 shadow-2xl shadow-black/70"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#f5b301]/15 text-[#f5b301]">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h2 id="admin-auth-title" className="text-base font-black text-white">
                تسجيل دخول الأدمن
              </h2>
              <p className="text-xs text-[#a3a3b5]">
                محمي بواسطة Firebase Authentication
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={handleClose}
            aria-label="إغلاق"
            className="rounded-xl p-1.5 text-[#a3a3b5] transition hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          <div className="space-y-1.5">
            <label htmlFor="admin-email-input" className="block text-xs font-bold text-[#d4d4e0]">
              البريد الإلكتروني
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b6b80]" />
              <input
                id="admin-email-input"
                type="email"
                autoComplete="username"
                autoFocus
                dir="ltr"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  if (error) setError(null)
                }}
                placeholder="admin@example.com"
                className="w-full rounded-xl border border-white/15 bg-[#0b0b0f] py-2.5 pr-9 pl-3 text-left text-sm text-white placeholder:text-[#6b6b80] focus:border-[#f5b301] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-password-input"
              className="block text-xs font-bold text-[#d4d4e0]"
            >
              كلمة المرور
            </label>
            <div className="relative">
              <input
                id="admin-password-input"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                dir="ltr"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  if (error) setError(null)
                }}
                placeholder="••••••••"
                className="w-full rounded-xl border border-white/15 bg-[#0b0b0f] py-2.5 pr-3 pl-10 text-left text-sm text-white placeholder:text-[#6b6b80] focus:border-[#f5b301] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                className="absolute left-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#a3a3b5] hover:bg-white/10 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-bold leading-relaxed text-rose-200"
            >
              {error}
            </p>
          )}

          <div className="flex items-center gap-2 pt-1.5">
            <button
              type="button"
              disabled={submitting}
              onClick={handleClose}
              className="flex-1 rounded-xl bg-white/8 px-4 py-2.5 text-xs font-bold text-[#d4d4e0] transition hover:bg-white/15 hover:text-white disabled:opacity-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#f5b301] px-4 py-2.5 text-xs font-extrabold text-[#0b0b0f] transition hover:bg-[#ffcf4a] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              <span>{submitting ? 'جارٍ الدخول...' : 'تسجيل الدخول'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
