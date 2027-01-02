import { useState } from 'react'
import { Loader2, LogIn, MessageSquare, Send, Star, Trash2 } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { formatDate } from '../../utils/format'
import { formatRatingTen } from '../../utils/rating'
import type { UserComment } from '../../types'

interface CommentsSectionProps {
  dramaId: string
  episodeId?: string
  title: string
  placeholder: string
  comments: UserComment[]
  userRating?: number
  compact?: boolean
}

export function CommentsSection({
  dramaId,
  episodeId,
  title,
  placeholder,
  comments,
  userRating,
  compact = false,
}: CommentsSectionProps) {
  const { viewerUser, adminMode, openViewerAuthModal, addComment, deleteComment } = useApp()
  const [text, setText] = useState('')
  const [posting, setPosting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!viewerUser) {
      openViewerAuthModal('سجّل الدخول أو أنشئ حساباً لنشر تعليقك وربطه بحسابك.')
      return
    }
    if (!text.trim()) return
    setPosting(true)
    const ok = await addComment(dramaId, text, {
      episodeId,
      rating: episodeId ? undefined : userRating,
    })
    setPosting(false)
    if (ok) setText('')
  }

  return (
    <div
      className={`rounded-3xl border border-white/8 bg-[#15151d] ${
        compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
      }`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-extrabold text-white sm:text-lg">
          <MessageSquare className="h-5 w-5 text-[#e50914]" />
          <span>
            {title} ({comments.length})
          </span>
        </h3>
        {!viewerUser && (
          <button
            type="button"
            onClick={() => openViewerAuthModal('سجّل الدخول أو أنشئ حساباً لنشر تعليقك.')}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-3 py-1.5 text-[11px] font-bold text-[#f5b301] transition hover:bg-white/15"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>سجّل الدخول للتعليق</span>
          </button>
        )}
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="mb-5 flex flex-col gap-2.5 sm:flex-row">
        <textarea
          rows={compact ? 2 : 3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => {
            if (!viewerUser) {
              openViewerAuthModal('سجّل الدخول أو أنشئ حساباً لنشر تعليقك وربطه بحسابك.')
            }
          }}
          placeholder={viewerUser ? placeholder : 'سجّل الدخول لإضافة تعليقك...'}
          className="flex-1 rounded-2xl border border-white/10 bg-[#0b0b0f] p-3 text-sm text-white placeholder:text-[#6b6b80] focus:border-[#e50914] focus:outline-none"
        />
        <button
          type="submit"
          disabled={posting || (Boolean(viewerUser) && !text.trim())}
          className="inline-flex h-fit items-center justify-center gap-2 rounded-2xl bg-[#e50914] px-5 py-3 text-xs font-extrabold text-white transition hover:bg-[#ff1f2b] disabled:opacity-45 sm:self-end"
        >
          {posting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          <span>{viewerUser ? 'نشر' : 'دخول للنشر'}</span>
        </button>
      </form>

      {comments.length === 0 ? (
        <p className="py-6 text-center text-xs text-[#6b6b80]">
          {episodeId
            ? 'لا توجد تعليقات على هذه الحلقة بعد. كن أول من يشارك رأيه!'
            : 'كن أول من يضيف تعليقاً على هذا العمل!'}
        </p>
      ) : (
        <div className="space-y-2.5">
          {comments.map((c) => {
            const canDelete = Boolean(adminMode || (viewerUser && c.uid === viewerUser.uid) || !c.uid)
            return (
              <div
                key={c.id}
                className="rounded-2xl border border-white/6 bg-[#0b0b0f]/75 p-3.5 sm:p-4"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {c.authorPhoto ? (
                      <img
                        src={c.authorPhoto}
                        alt={c.author}
                        className="h-7 w-7 shrink-0 rounded-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#e50914] to-[#7a0a12] text-[11px] font-black text-white">
                        {c.author.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-extrabold text-white sm:text-sm">
                          {c.author}
                        </span>
                        {c.rating && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#f5b301]/15 px-2 py-0.5 text-[10px] font-bold text-[#f5b301]">
                            <Star className="h-2.5 w-2.5 fill-[#f5b301]" />
                            {formatRatingTen(c.rating)}/10
                          </span>
                        )}
                      </div>
                      <span className="block text-[10px] text-[#6b6b80]">
                        {formatDate(c.createdAt)}
                      </span>
                    </div>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => deleteComment(c.id, Boolean(c.uid))}
                      className="shrink-0 rounded-lg p-1.5 text-[#6b6b80] transition hover:bg-white/10 hover:text-rose-400"
                      aria-label="حذف التعليق"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-[#d4d4e0] sm:text-sm">{c.text}</p>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
