import React from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { reportCrash } from '../../services/crashReporting'

interface ErrorBoundaryState {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    reportCrash(error, `ErrorBoundary:${info.componentStack?.slice(0, 120) ?? ''}`)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="flex min-h-screen flex-col items-center justify-center bg-[#0b0b0f] px-6 text-center text-white"
        >
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-black">حدث خطأ غير متوقع</h1>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-[#a3a3b5]">
            تم تسجيل تفاصيل الخطأ تلقائياً للمساعدة في إصلاحه. يمكنك إعادة تحميل التطبيق للمتابعة.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#e50914] px-6 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#ff1f2b]"
          >
            <RotateCcw className="h-4 w-4" />
            <span>إعادة تحميل التطبيق</span>
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
