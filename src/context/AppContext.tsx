import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import type { User } from 'firebase/auth'
import { ConfirmDialog } from '../components/common/ConfirmDialog'
import type { ConfirmDialogState } from '../components/common/ConfirmDialog'
import { ADMIN_ALLOWED_EMAIL } from '../config/admin'
import { SEED_COMMENTS, SEED_DRAMAS, SEED_USER_STATES, SEED_WATCH_PROGRESS } from '../data/seedDramas'
import { auth, formatFirebaseAuthError } from '../services/firebase'
import {
  batchSaveDramasToFirestore,
  deleteDramaFromFirestore,
  fetchDramasFromFirestore,
  saveDramaToFirestore,
  subscribeToDramas,
} from '../services/firestoreDramas'
import { cacheDb, DEFAULT_SETTINGS, storageService } from '../services/storage'
import type {
  AppDataBackup,
  AppSettings,
  Drama,
  LibraryStatus,
  PageRoute,
  PersonalDataBackup,
  SubtitleStyle,
  ToastMessage,
  UserComment,
  UserDramaState,
  WatchProgress,
} from '../types'

export type FirestoreSyncStatus = 'connecting' | 'connected' | 'empty' | 'error'

interface NavigationState {
  route: PageRoute
  dramaId?: string
  episodeId?: string
  exploreGenre?: string
  exploreQuery?: string
  autoOpenPlayer?: boolean
}

interface AppContextValue {
  dramas: Drama[]
  userStates: Record<string, UserDramaState>
  watchProgress: Record<string, WatchProgress>
  comments: UserComment[]
  settings: AppSettings
  nav: NavigationState
  toasts: ToastMessage[]
  searchHistory: string[]
  firestoreStatus: FirestoreSyncStatus
  firestoreError: string | null
  adminMode: boolean
  adminUser: User | null
  adminAuthLoading: boolean

  // Navigation
  navigate: (next: NavigationState) => void
  openDrama: (dramaId: string, options?: { episodeId?: string; autoPlay?: boolean }) => void

  // Admin Mode (Firebase Authentication Email/Password)
  signInAdmin: (email: string, password: string) => Promise<void>
  signOutAdmin: () => Promise<void>

  // Drama CRUD (Admin + Firestore auto-sync)
  addDrama: (drama: Drama) => void
  updateDrama: (drama: Drama) => void
  deleteDrama: (dramaId: string) => void
  resetSeedData: () => void
  syncLocalDramasToFirestore: () => Promise<void>
  refreshDramasFromFirestore: () => Promise<void>

  // User interactions (stored per-user in localStorage)
  getUserState: (dramaId: string) => UserDramaState
  setLibraryStatus: (dramaId: string, status: LibraryStatus) => void
  toggleLike: (dramaId: string) => void
  setUserRating: (dramaId: string, rating: number) => void
  markEpisodeWatched: (dramaId: string, episodeId: string, watched: boolean) => void
  saveEpisodeProgress: (progress: Omit<WatchProgress, 'percentage' | 'updatedAt'>) => void
  removeProgressItem: (dramaId: string) => void
  clearWatchHistory: () => void

  // Comments
  addComment: (dramaId: string, text: string, rating?: number) => void
  deleteComment: (commentId: string) => void

  // Settings & backup
  updateSettings: (patch: Partial<AppSettings>) => void
  updateSubtitleStyle: (patch: Partial<SubtitleStyle>) => void
  addSearchHistory: (term: string) => void
  clearSearchHistory: () => void
  buildBackup: () => AppDataBackup
  buildPersonalBackup: () => PersonalDataBackup
  importBackup: (backup: AppDataBackup) => void
  importPersonalBackup: (backup: PersonalDataBackup) => void
  mergeDramas: (newDramas: Drama[]) => void
  clearTmdbCache: () => Promise<void>

  // Toasts & Confirm Dialog
  notify: (type: ToastMessage['type'], title: string, description?: string) => void
  dismissToast: (id: string) => void
  confirm: (options: ConfirmDialogState) => Promise<boolean>
}

const AppContext = createContext<AppContextValue | null>(null)

function createDefaultUserState(): UserDramaState {
  return {
    status: 'none',
    liked: false,
    watchedEpisodeIds: [],
    updatedAt: new Date().toISOString(),
  }
}

function parseHashToNav(): NavigationState {
  const raw = window.location.hash.replace(/^#\/?/, '')
  if (!raw || raw === 'home') return { route: 'home' }
  const parts = raw.split('?')
  const pathParts = parts[0].split('/').filter(Boolean)
  const params = new URLSearchParams(parts[1] ?? '')

  if (pathParts[0] === 'explore') {
    return {
      route: 'explore',
      exploreGenre: params.get('genre') ?? undefined,
      exploreQuery: params.get('q') ?? undefined,
    }
  }
  if (pathParts[0] === 'drama' && pathParts[1]) {
    return {
      route: 'details',
      dramaId: pathParts[1],
      episodeId: params.get('ep') ?? undefined,
      autoOpenPlayer: params.get('play') === '1',
    }
  }
  if (pathParts[0] === 'ranking') return { route: 'ranking' }
  if (pathParts[0] === 'library') return { route: 'library' }
  if (pathParts[0] === 'settings') return { route: 'settings' }
  return { route: 'home' }
}

function navToHash(nav: NavigationState): string {
  switch (nav.route) {
    case 'home':
      return '#/home'
    case 'explore': {
      const p = new URLSearchParams()
      if (nav.exploreGenre) p.set('genre', nav.exploreGenre)
      if (nav.exploreQuery) p.set('q', nav.exploreQuery)
      const q = p.toString()
      return q ? `#/explore?${q}` : '#/explore'
    }
    case 'details': {
      const p = new URLSearchParams()
      if (nav.episodeId) p.set('ep', nav.episodeId)
      if (nav.autoOpenPlayer) p.set('play', '1')
      const q = p.toString()
      return q ? `#/drama/${nav.dramaId}?${q}` : `#/drama/${nav.dramaId}`
    }
    case 'ranking':
      return '#/ranking'
    case 'library':
      return '#/library'
    case 'settings':
      return '#/settings'
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [dramas, setDramas] = useState<Drama[]>(() => storageService.getDramas(SEED_DRAMAS))
  const [userStates, setUserStates] = useState<Record<string, UserDramaState>>(() =>
    storageService.getUserStates(SEED_USER_STATES),
  )
  const [watchProgress, setWatchProgress] = useState<Record<string, WatchProgress>>(() =>
    storageService.getWatchProgress(SEED_WATCH_PROGRESS),
  )
  const [comments, setComments] = useState<UserComment[]>(() =>
    storageService.getComments(SEED_COMMENTS),
  )
  const [settings, setSettings] = useState<AppSettings>(() => storageService.getSettings())
  const [searchHistory, setSearchHistory] = useState<string[]>(() =>
    storageService.getSearchHistory(),
  )
  const [nav, setNav] = useState<NavigationState>(() => parseHashToNav())
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const [firestoreStatus, setFirestoreStatus] = useState<FirestoreSyncStatus>('connecting')
  const [firestoreError, setFirestoreError] = useState<string | null>(null)
  const [adminUser, setAdminUser] = useState<User | null>(null)
  const [adminAuthLoading, setAdminAuthLoading] = useState<boolean>(true)
  const adminMode = Boolean(adminUser)
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null)
  const confirmResolverRef = useRef<((value: boolean) => void) | null>(null)

  // Listen to Firebase Auth state for admin access (catalog reading stays public for everyone)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (
        user &&
        ADMIN_ALLOWED_EMAIL &&
        user.email?.toLowerCase() !== ADMIN_ALLOWED_EMAIL
      ) {
        void signOut(auth)
        setAdminUser(null)
      } else {
        setAdminUser(user)
      }
      setAdminAuthLoading(false)
    })
    return () => unsubscribe()
  }, [])

  const confirm = useCallback((options: ConfirmDialogState): Promise<boolean> => {
    return new Promise((resolve) => {
      confirmResolverRef.current = resolve
      setConfirmDialog(options)
    })
  }, [])

  const handleConfirmClose = useCallback((accepted: boolean) => {
    const resolver = confirmResolverRef.current
    confirmResolverRef.current = null
    setConfirmDialog(null)
    resolver?.(accepted)
  }, [])

  // Subscribe to Firestore shared dramas catalog (real-time across all devices)
  useEffect(() => {
    const unsubscribe = subscribeToDramas(
      (cloudDramas) => {
        setFirestoreError(null)
        if (cloudDramas.length === 0) {
          setFirestoreStatus('empty')
        } else {
          setFirestoreStatus('connected')
          setDramas(cloudDramas)
        }
      },
      (errMessage) => {
        setFirestoreStatus('error')
        setFirestoreError(errMessage)
      },
    )
    return () => unsubscribe()
  }, [])

  // Cache dramas locally for instant startup & offline fallback;
  // per-user player settings, favorites, progress, and comments stay strictly in localStorage.
  useEffect(() => {
    storageService.saveDramas(dramas)
  }, [dramas])

  useEffect(() => {
    storageService.saveUserStates(userStates)
  }, [userStates])

  useEffect(() => {
    storageService.saveWatchProgress(watchProgress)
  }, [watchProgress])

  useEffect(() => {
    storageService.saveComments(comments)
  }, [comments])

  useEffect(() => {
    storageService.saveSettings(settings)
  }, [settings])

  useEffect(() => {
    storageService.saveSearchHistory(searchHistory)
  }, [searchHistory])

  // Sync browser back/forward buttons
  useEffect(() => {
    const onHashChange = () => setNav(parseHashToNav())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }])
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id))
      }, 3600)
    },
    [],
  )

  const navigate = useCallback((next: NavigationState) => {
    setNav(next)
    const nextHash = navToHash(next)
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const openDrama = useCallback(
    (dramaId: string, options?: { episodeId?: string; autoPlay?: boolean }) => {
      navigate({
        route: 'details',
        dramaId,
        episodeId: options?.episodeId,
        autoOpenPlayer: options?.autoPlay,
      })
    },
    [navigate],
  )

  const signInAdmin = useCallback(
    async (email: string, password: string): Promise<void> => {
      const cleanEmail = email.trim()
      try {
        const credential = await signInWithEmailAndPassword(auth, cleanEmail, password)
        if (
          ADMIN_ALLOWED_EMAIL &&
          credential.user.email?.toLowerCase() !== ADMIN_ALLOWED_EMAIL
        ) {
          await signOut(auth)
          throw new Error('هذا الحساب غير مصرح له بالدخول إلى لوحة الإدارة.')
        }
        setAdminUser(credential.user)
        notify('success', 'تم تسجيل دخول الأدمن بنجاح', credential.user.email ?? undefined)
        navigate({ route: 'settings' })
      } catch (err) {
        if (err instanceof Error && err.message.includes('غير مصرح')) {
          throw err
        }
        throw new Error(formatFirebaseAuthError(err))
      }
    },
    [navigate, notify],
  )

  const signOutAdmin = useCallback(async (): Promise<void> => {
    try {
      await signOut(auth)
      setAdminUser(null)
      notify('info', 'تم تسجيل خروج الأدمن')
    } catch (err) {
      notify('error', 'تعذر تسجيل الخروج', formatFirebaseAuthError(err))
    }
  }, [notify])

  const getUserState = useCallback(
    (dramaId: string): UserDramaState => userStates[dramaId] ?? createDefaultUserState(),
    [userStates],
  )

  const setLibraryStatus = useCallback(
    (dramaId: string, status: LibraryStatus) => {
      setUserStates((prev) => {
        const current = prev[dramaId] ?? createDefaultUserState()
        return {
          ...prev,
          [dramaId]: { ...current, status, updatedAt: new Date().toISOString() },
        }
      })
      const label =
        status === 'watching'
          ? 'تمت الإضافة إلى «أتابع حالياً»'
          : status === 'watchlist'
            ? 'تمت الإضافة إلى «قائمة المشاهدة»'
            : status === 'completed'
              ? 'تم تحديد المسلسل كـ «مكتمل»'
              : 'تمت الإزالة من قائمتك'
      notify('success', label)
    },
    [notify],
  )

  const toggleLike = useCallback(
    (dramaId: string) => {
      let nowLiked = false
      setUserStates((prev) => {
        const current = prev[dramaId] ?? createDefaultUserState()
        nowLiked = !current.liked
        return {
          ...prev,
          [dramaId]: { ...current, liked: nowLiked, updatedAt: new Date().toISOString() },
        }
      })
      setDramas((prev) =>
        prev.map((d) =>
          d.id === dramaId
            ? { ...d, likesCount: Math.max(0, d.likesCount + (nowLiked ? 1 : -1)) }
            : d,
        ),
      )
      notify(nowLiked ? 'success' : 'info', nowLiked ? 'تم الإعجاب بالمسلسل' : 'تم إلغاء الإعجاب')
    },
    [notify],
  )

  const setUserRating = useCallback(
    (dramaId: string, rating: number) => {
      const clamped = Math.min(100, Math.max(1, Math.round(rating)))
      setUserStates((prev) => {
        const current = prev[dramaId] ?? createDefaultUserState()
        return {
          ...prev,
          [dramaId]: { ...current, userRating: clamped, updatedAt: new Date().toISOString() },
        }
      })
      notify('success', `تم حفظ تقييمك: ${clamped}/100`)
    },
    [notify],
  )

  const markEpisodeWatched = useCallback((dramaId: string, episodeId: string, watched: boolean) => {
    setUserStates((prev) => {
      const current = prev[dramaId] ?? createDefaultUserState()
      const set = new Set(current.watchedEpisodeIds)
      if (watched) set.add(episodeId)
      else set.delete(episodeId)
      return {
        ...prev,
        [dramaId]: {
          ...current,
          watchedEpisodeIds: Array.from(set),
          status: current.status === 'none' && watched ? 'watching' : current.status,
          updatedAt: new Date().toISOString(),
        },
      }
    })
  }, [])

  const saveEpisodeProgress = useCallback(
    (input: Omit<WatchProgress, 'percentage' | 'updatedAt'>) => {
      if (!input.duration || input.duration <= 0) return
      const percentage = Math.min(100, Math.round((input.currentTime / input.duration) * 100))
      const entry: WatchProgress = {
        ...input,
        percentage,
        updatedAt: new Date().toISOString(),
      }
      setWatchProgress((prev) => ({
        ...prev,
        [input.dramaId]: entry,
      }))
      // Auto mark watched when >= 90%
      if (percentage >= 90) {
        setUserStates((prev) => {
          const current = prev[input.dramaId] ?? createDefaultUserState()
          if (current.watchedEpisodeIds.includes(input.episodeId)) return prev
          return {
            ...prev,
            [input.dramaId]: {
              ...current,
              watchedEpisodeIds: [...current.watchedEpisodeIds, input.episodeId],
              status: current.status === 'none' ? 'watching' : current.status,
              updatedAt: new Date().toISOString(),
            },
          }
        })
      }
    },
    [],
  )

  const removeProgressItem = useCallback(
    (dramaId: string) => {
      setWatchProgress((prev) => {
        const next = { ...prev }
        delete next[dramaId]
        return next
      })
      notify('info', 'تمت الإزالة من «أكمل المشاهدة»')
    },
    [notify],
  )

  const clearWatchHistory = useCallback(() => {
    setWatchProgress({})
    storageService.clearWatchHistory()
    notify('info', 'تم مسح سجل المشاهدة بالكامل')
  }, [notify])

  const addDrama = useCallback(
    (drama: Drama) => {
      if (!auth.currentUser) {
        notify('error', 'مطلوب تسجيل دخول الأدمن', 'سجّل الدخول أولاً لإضافة المسلسلات إلى Firestore.')
        return
      }
      setDramas((prev) => [drama, ...prev])
      notify('success', `تمت إضافة «${drama.titleAr}» بنجاح`)
      void saveDramaToFirestore(drama)
        .then(() => {
          setFirestoreStatus('connected')
          setFirestoreError(null)
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : 'تعذر الحفظ في Firestore'
          setFirestoreStatus('error')
          setFirestoreError(msg)
          notify('warning', 'حُفظ محلياً فقط — تعذر الحفظ في Firestore', msg)
        })
    },
    [notify],
  )

  const updateDrama = useCallback(
    (drama: Drama) => {
      if (!auth.currentUser) {
        notify('error', 'مطلوب تسجيل دخول الأدمن', 'سجّل الدخول أولاً لتعديل المسلسلات في Firestore.')
        return
      }
      setDramas((prev) => prev.map((d) => (d.id === drama.id ? drama : d)))
      notify('success', `تم تحديث «${drama.titleAr}»`)
      void saveDramaToFirestore(drama)
        .then(() => {
          setFirestoreStatus('connected')
          setFirestoreError(null)
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : 'تعذر التحديث في Firestore'
          setFirestoreStatus('error')
          setFirestoreError(msg)
          notify('warning', 'حُفظ محلياً فقط — تعذر التحديث في Firestore', msg)
        })
    },
    [notify],
  )

  const deleteDrama = useCallback(
    (dramaId: string) => {
      if (!auth.currentUser) {
        notify('error', 'مطلوب تسجيل دخول الأدمن', 'سجّل الدخول أولاً لحذف المسلسلات من Firestore.')
        return
      }
      setDramas((prev) => prev.filter((d) => d.id !== dramaId))
      setWatchProgress((prev) => {
        const next = { ...prev }
        delete next[dramaId]
        return next
      })
      notify('info', 'تم حذف المسلسل')
      void deleteDramaFromFirestore(dramaId).catch((err) => {
        const msg = err instanceof Error ? err.message : 'تعذر الحذف من Firestore'
        setFirestoreStatus('error')
        setFirestoreError(msg)
        notify('warning', 'حُذف محلياً فقط — تعذر الحذف من Firestore', msg)
      })
    },
    [notify],
  )

  const syncLocalDramasToFirestore = useCallback(async () => {
    if (!auth.currentUser) {
      notify('error', 'مطلوب تسجيل دخول الأدمن', 'سجّل الدخول أولاً لرفع المسلسلات إلى Firestore.')
      return
    }
    try {
      await batchSaveDramasToFirestore(dramas)
      setFirestoreStatus('connected')
      setFirestoreError(null)
      notify('success', `تم رفع ${dramas.length} مسلسل بنجاح إلى Firestore`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر رفع المسلسلات إلى Firestore'
      setFirestoreStatus('error')
      setFirestoreError(msg)
      notify('error', 'فشل الرفع إلى Firestore', msg)
    }
  }, [dramas, notify])

  const refreshDramasFromFirestore = useCallback(async () => {
    setFirestoreStatus('connecting')
    try {
      const cloudDramas = await fetchDramasFromFirestore()
      setFirestoreError(null)
      if (cloudDramas.length === 0) {
        setFirestoreStatus('empty')
        notify('info', 'مجموعة dramas في Firestore فارغة حالياً')
      } else {
        setDramas(cloudDramas)
        setFirestoreStatus('connected')
        notify('success', `تمت مزامنة ${cloudDramas.length} مسلسل من Firestore`)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر الاتصال بـ Firestore'
      setFirestoreStatus('error')
      setFirestoreError(msg)
      notify('error', 'فشل تحديث البيانات من Firestore', msg)
    }
  }, [notify])

  const resetSeedData = useCallback(() => {
    setDramas(SEED_DRAMAS)
    setUserStates(SEED_USER_STATES)
    setWatchProgress(SEED_WATCH_PROGRESS)
    setComments(SEED_COMMENTS)
    setSettings(DEFAULT_SETTINGS)
    notify('success', 'تمت استعادة البيانات التجريبية محلياً')
  }, [notify])

  const addComment = useCallback(
    (dramaId: string, text: string, rating?: number) => {
      const trimmed = text.trim()
      if (!trimmed) return
      const newComment: UserComment = {
        id: `c-${Date.now()}`,
        dramaId,
        author: settings.userName.trim() || 'مشاهد سينو دراما',
        text: trimmed,
        rating,
        createdAt: new Date().toISOString(),
      }
      setComments((prev) => [newComment, ...prev])
      notify('success', 'تم نشر تعليقك بنجاح')
    },
    [notify, settings.userName],
  )

  const deleteComment = useCallback(
    (commentId: string) => {
      setComments((prev) => prev.filter((c) => c.id !== commentId))
      notify('info', 'تم حذف التعليق')
    },
    [notify],
  )

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }))
  }, [])

  const updateSubtitleStyle = useCallback((patch: Partial<SubtitleStyle>) => {
    setSettings((prev) => ({
      ...prev,
      subtitleStyle: { ...prev.subtitleStyle, ...patch },
    }))
  }, [])

  const addSearchHistory = useCallback((term: string) => {
    const clean = term.trim()
    if (clean.length < 2) return
    setSearchHistory((prev) => [clean, ...prev.filter((t) => t !== clean)].slice(0, 8))
  }, [])

  const clearSearchHistory = useCallback(() => setSearchHistory([]), [])

  const buildBackup = useCallback(
    () =>
      storageService.exportBackup({
        dramas,
        userStates,
        watchProgress,
        comments,
        settings,
      }),
    [comments, dramas, settings, userStates, watchProgress],
  )

  const buildPersonalBackup = useCallback((): PersonalDataBackup => {
    const { tmdbApiKey: _omit, ...preferences } = settings
    void _omit
    return {
      type: 'personal',
      version: 1,
      exportedAt: new Date().toISOString(),
      userStates,
      watchProgress,
      comments,
      preferences,
    }
  }, [comments, settings, userStates, watchProgress])

  const importPersonalBackup = useCallback(
    (backup: PersonalDataBackup) => {
      if (backup.userStates) setUserStates(backup.userStates)
      if (backup.watchProgress) setWatchProgress(backup.watchProgress)
      if (backup.comments) setComments(backup.comments)
      if (backup.preferences) {
        setSettings((prev) => ({
          ...DEFAULT_SETTINGS,
          ...prev,
          ...backup.preferences,
          tmdbApiKey: prev.tmdbApiKey,
        }))
      }
      notify('success', 'تم استعادة مفضلاتك وإعداداتك الشخصية بنجاح')
    },
    [notify],
  )

  const importBackup = useCallback(
    (backup: AppDataBackup) => {
      if (!auth.currentUser) {
        notify('error', 'مطلوب تسجيل دخول الأدمن', 'سجّل الدخول أولاً لاستيراد بيانات الموقع.')
        return
      }
      if (backup.dramas.length > 0) {
        setDramas(backup.dramas)
        void batchSaveDramasToFirestore(backup.dramas)
          .then(() => {
            setFirestoreStatus('connected')
            setFirestoreError(null)
          })
          .catch((err) => {
            const msg = err instanceof Error ? err.message : 'تعذر مزامنة النسخة مع Firestore'
            setFirestoreStatus('error')
            setFirestoreError(msg)
            notify('warning', 'استُوردت محلياً — تعذر رفعها إلى Firestore', msg)
          })
      }
      if (backup.userStates) setUserStates(backup.userStates)
      if (backup.watchProgress) setWatchProgress(backup.watchProgress)
      if (backup.comments) setComments(backup.comments)
      if (backup.settings) setSettings({ ...DEFAULT_SETTINGS, ...backup.settings })
      notify('success', `تم استيراد النسخة الاحتياطية (${backup.dramas.length} مسلسل)`)
    },
    [notify],
  )

  const mergeDramas = useCallback(
    (newDramas: Drama[]) => {
      if (!auth.currentUser) {
        notify('error', 'مطلوب تسجيل دخول الأدمن', 'سجّل الدخول أولاً لاستيراد المسلسلات من CSV.')
        return
      }
      const existingIds = new Set(dramas.map((d) => d.id))
      const unique = newDramas.filter((d) => !existingIds.has(d.id))
      if (unique.length > 0) {
        setDramas((prev) => {
          const prevIds = new Set(prev.map((d) => d.id))
          return [...unique.filter((d) => !prevIds.has(d.id)), ...prev]
        })
        void batchSaveDramasToFirestore(unique)
          .then(() => {
            setFirestoreStatus('connected')
            setFirestoreError(null)
          })
          .catch((err) => {
            const msg = err instanceof Error ? err.message : 'تعذر رفع ملف CSV إلى Firestore'
            setFirestoreStatus('error')
            setFirestoreError(msg)
            notify('warning', 'أُضيفت محلياً — تعذر رفعها إلى Firestore', msg)
          })
      }
      notify('success', `تم استيراد ${newDramas.length} مسلسل من ملف CSV`)
    },
    [dramas, notify],
  )

  const clearTmdbCache = useCallback(async () => {
    await cacheDb.clear()
    notify('info', 'تم مسح الذاكرة المؤقتة لـ TMDB')
  }, [notify])

  const value = useMemo<AppContextValue>(
    () => ({
      dramas,
      userStates,
      watchProgress,
      comments,
      settings,
      nav,
      toasts,
      searchHistory,
      firestoreStatus,
      firestoreError,
      adminMode,
      adminUser,
      adminAuthLoading,
      navigate,
      openDrama,
      signInAdmin,
      signOutAdmin,
      addDrama,
      updateDrama,
      deleteDrama,
      resetSeedData,
      syncLocalDramasToFirestore,
      refreshDramasFromFirestore,
      getUserState,
      setLibraryStatus,
      toggleLike,
      setUserRating,
      markEpisodeWatched,
      saveEpisodeProgress,
      removeProgressItem,
      clearWatchHistory,
      addComment,
      deleteComment,
      updateSettings,
      updateSubtitleStyle,
      addSearchHistory,
      clearSearchHistory,
      buildBackup,
      buildPersonalBackup,
      importBackup,
      importPersonalBackup,
      mergeDramas,
      clearTmdbCache,
      notify,
      dismissToast,
      confirm,
    }),
    [
      addComment,
      addDrama,
      addSearchHistory,
      adminAuthLoading,
      adminMode,
      adminUser,
      buildBackup,
      buildPersonalBackup,
      clearSearchHistory,
      clearTmdbCache,
      clearWatchHistory,
      comments,
      confirm,
      deleteComment,
      deleteDrama,
      dismissToast,
      dramas,
      firestoreError,
      firestoreStatus,
      getUserState,
      importBackup,
      importPersonalBackup,
      markEpisodeWatched,
      mergeDramas,
      nav,
      navigate,
      notify,
      openDrama,
      refreshDramasFromFirestore,
      removeProgressItem,
      resetSeedData,
      saveEpisodeProgress,
      searchHistory,
      setLibraryStatus,
      setUserRating,
      settings,
      signInAdmin,
      signOutAdmin,
      syncLocalDramasToFirestore,
      toasts,
      toggleLike,
      updateDrama,
      updateSettings,
      updateSubtitleStyle,
      userStates,
      watchProgress,
    ],
  )

  return (
    <AppContext.Provider value={value}>
      {children}
      <ConfirmDialog
        dialog={confirmDialog}
        onConfirm={() => handleConfirmClose(true)}
        onCancel={() => handleConfirmClose(false)}
      />
    </AppContext.Provider>
  )
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
