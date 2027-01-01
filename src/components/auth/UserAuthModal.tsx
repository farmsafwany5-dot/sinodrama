import { useEffect, useState } from 'react'
import { Eye, EyeOff, Loader2, LogIn, Mail, User as UserIcon, UserPlus, X } from 'lucide-react'

interface UserAuthModalProps {
  open: boolean
  reason?: string | null
  onClose: () => void
  onSignIn: (email: string, password: string) => Promise<void>
  onSignUp: (email: string, password: string, displayName: string) => Promise<void>
  onGoogleSignIn: () => Promise<void>
}

export function UserAuthModal({
  open,
  reason,
  onClose,
  onSignIn,
  onSignUp,
  onGoogleSignIn,
}: UserAuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting && !googleBusy) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [googleBusy, onClose, open, submitting])

  if (!open) return null

  const busy = submitting || googleBusy

  const handleClose = () => {
    if (busy) return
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
    if (mode === 'signup' && displayName.trim().length < 2) {
      setError('يرجى إدخال اسم العرض (حرفان على الأقل).')
      return
    }
    if (mode === 'signup' && password.length < 6) {
      setError('يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      if (mode === 'signup') {
        await onSignUp(cleanEmail, password, displayName.trim())
      } else {
        await onSignIn(cleanEmail, password)
      }
      setDisplayName('')
      setEmail('')
      setPassword('')
      setShowPassword(false)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إتمام العملية. حاول مرة أخرى.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleGoogle = async () => {
    setGoogleBusy(true)
    setError(null)
    try {
      await onGoogleSignIn()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول عبر Google.')
    } finally {
      setGoogleBusy(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="viewer-auth-title"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={handleClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-white/12 bg-[#15151d] p-5 shadow-2xl shadow-black/70 sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/icon.png"
              alt="سينو دراما"
              className="h-10 w-10 rounded-xl border border-white/10 object-cover"
            />
            <div>
              <h2 id="viewer-auth-title" className="text-base font-black text-white">
                {mode === 'login' ? 'تسجيل الدخول' : 'إنشاء حساب جديد'}
              </h2>
              <p className="text-xs text-[#a3a3b5]">
                احفظ قائمتك ومشاهداتك وتعليقاتك عبر جميع أجهزتك
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleClose}
            aria-label="إغلاق"
            className="rounded-xl p-1.5 text-[#a3a3b5] transition hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {reason && (
          <div className="mb-4 rounded-2xl border border-[#f5b301]/30 bg-[#f5b301]/10 px-3.5 py-2.5 text-xs font-bold text-[#ffdf7a]">
            {reason}
          </div>
        )}

        {/* Google Sign-In */}
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleGoogle()}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-2.5 text-sm font-extrabold text-[#111] transition hover:bg-slate-100 disabled:opacity-60"
        >
          {googleBusy ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#111]" />
          ) : (
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.74 12.27c0-.85-.07-1.68-.21-2.48H12v4.69h6.58a5.62 5.62 0 0 1-2.44 3.69v3.06h3.95c2.31-2.13 3.65-5.27 3.65-8.96Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.3 0 6.07-1.09 8.09-2.97l-3.95-3.06c-1.1.73-2.5 1.17-4.14 1.17-3.19 0-5.89-2.15-6.86-5.04H1.06v3.16A12 12 0 0 0 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.14 14.1a7.2 7.2 0 0 1 0-4.2V6.74H1.06a12 12 0 0 0 0 10.52l4.08-3.16Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.86c1.8 0 3.4.62 4.67 1.83l3.5-3.5C18.06 1.2 15.3 0 12 0A12 12 0 0 0 1.06 6.74l4.08 3.16C6.11 7.01 8.81 4.86 12 4.86Z"
              />
            </svg>
          )}
          <span>المتابعة باستخدام Google</span>
        </button>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-white/10" />
          <span className="text-[11px] font-bold text-[#6b6b80]">أو بالبريد الإلكتروني</span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        {/* Mode Tabs */}
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-[#0b0b0f] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login')
              setError(null)
            }}
            className={`rounded-lg py-2 text-xs font-extrabold transition ${
              mode === 'login' ? 'bg-[#e50914] text-white' : 'text-[#a3a3b5] hover:text-white'
            }`}
          >
            تسجيل الدخول
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup')
              setError(null)
            }}
            className={`rounded-lg py-2 text-xs font-extrabold transition ${
              mode === 'signup' ? 'bg-[#e50914] text-white' : 'text-[#a3a3b5] hover:text-white'
            }`}
          >
            إنشاء حساب
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          {mode === 'signup' && (
            <div className="space-y-1">
              <label htmlFor="viewer-name-input" className="block text-xs font-bold text-[#d4d4e0]">
                اسم العرض
              </label>
              <div className="relative">
                <UserIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b6b80]" />
                <input
                  id="viewer-name-input"
                  type="text"
                  value={displayName}
                  onChange={(e) => {
                    setDisplayName(e.target.value)
                    if (error) setError(null)
                  }}
                  placeholder="مثال: سارة"
                  className="w-full rounded-xl border border-white/15 bg-[#0b0b0f] py-2.5 pr-9 pl-3 text-sm text-white placeholder:text-[#6b6b80] focus:border-[#e50914] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="viewer-email-input" className="block text-xs font-bold text-[#d4d4e0]">
              البريد الإلكتروني
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b6b80]" />
              <input
                id="viewer-email-input"
                type="email"
                autoComplete="email"
                dir="ltr"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  if (error) setError(null)
                }}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-white/15 bg-[#0b0b0f] py-2.5 pr-9 pl-3 text-left text-sm text-white placeholder:text-[#6b6b80] focus:border-[#e50914] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="viewer-password-input"
              className="block text-xs font-bold text-[#d4d4e0]"
            >
              كلمة المرور
            </label>
            <div className="relative">
              <input
                id="viewer-password-input"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                dir="ltr"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  if (error) setError(null)
                }}
                placeholder="••••••••"
                className="w-full rounded-xl border border-white/15 bg-[#0b0b0f] py-2.5 pr-3 pl-10 text-left text-sm text-white placeholder:text-[#6b6b80] focus:border-[#e50914] focus:outline-none"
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

          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#e50914] px-4 py-3 text-sm font-extrabold text-white shadow-lg shadow-[#e50914]/25 transition hover:bg-[#ff1f2b] disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : mode === 'login' ? (
              <LogIn className="h-4 w-4" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            <span>
              {submitting
                ? 'جارٍ التنفيذ...'
                : mode === 'login'
                  ? 'تسجيل الدخول'
                  : 'إنشاء حساب'}
            </span>
          </button>
        </form>

        <p className="mt-3 text-center text-[11px] text-[#6b6b80]">
          يمكنك متابعة التصفح والمشاهدة كزائر بدون تسجيل دخول.
        </p>
      </div>
    </div>
  )
}
