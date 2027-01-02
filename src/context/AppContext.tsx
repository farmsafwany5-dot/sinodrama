import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth'
import type { User } from 'firebase/auth'
import { UserAuthModal } from '../components/auth/UserAuthModal'
import { ConfirmDialog } from '../components/common/ConfirmDialog'
import type { ConfirmDialogState } from '../components/common/ConfirmDialog'
import { ADMIN_ALLOWED_EMAIL } from '../config/admin'
import { SEED_COMMENTS, SEED_DRAMAS, SEED_USER_STATES, SEED_WATCH_PROGRESS } from '../data/seedDramas'
import { setupPwaInstallTracking, trackAppSession, trackEvent } from '../services/analytics'
import { initializeCrashReporting, setCrashUserId } from '../services/crashReporting'
import { adminAuth, auth, formatFirebaseAuthError, googleProvider } from '../services/firebase'
import {
  batchSaveDramasToFirestore,
  deleteDramaFromFirestore,
  fetchDramasFromFirestore,
  saveDramaToFirestore,
  subscribeToDramas,
} from '../services/firestoreDramas'
import {
  addCommentToFirestore,
  clearUserProgressInFirestore,
  deleteCommentFromFirestore,
  deleteUserProgressFromFirestore,
  saveUserDramaStateToFirestore,
  saveUserProgressToFirestore,
  setDramaLikeInFirestore,
  subscribeToUserLibrary,
  subscribeToUserProgress,
  syncUserProfileToFirestore,
} from '../services/firestoreUserData'
import { cacheDb, DEFAULT_SETTINGS, storageService } from '../services/storage'
import type {
  AppDataBackup,
  AppSettings,
  Drama,
  LibraryStatus,
  LibraryTab,
  PageRoute,
  PersonalDataBackup,
  RankingMode,
  SortOption,
  SubtitleStyle,
  ToastMessage,
  UserComment,
  UserDramaState,
  WatchProgress,
} from '../types'

export type FirestoreSyncStatus = 'connecting' | 'connected' | 'empty' | 'error'

export interface NavigationState {
  route: PageRoute
  dramaId?: string
  characterId?: string
  episodeId?: string
  exploreGenre?: string
  exploreQuery?: string
  exploreSort?: SortOption
  rankingMode?: RankingMode
  libraryTab?: LibraryTab
  autoOpenPlayer?: boolean
}

interface AppContextValue {
  dramas: Drama[]
  userStates: Record<string, UserDramaState>
  likedCharacterIds: string[]
  watchProgress: Record<string, WatchProgress>
  comments: UserComment[]
  settings: AppSettings
  nav: NavigationState
  toasts: ToastMessage[]
  searchHistory: string[]
  firestoreStatus: FirestoreSyncStatus
  firestoreError: string | null

  // Drawer UI
  drawerOpen: boolean
  setDrawerOpen: (open: boolean) => void

  // Viewer Account (Firebase Auth: Email/Password + Google)
  viewerUser: User | null
  viewerAuthLoading: boolean
  signInViewer: (email: string, password: string) => Promise<void>
  signUpViewer: (email: string, password: string, displayName: string) => Promise<void>
  signInViewerWithGoogle: () => Promise<void>
  signOutViewer: () => Promise<void>
  openViewerAuthModal: (reason?: string) => void

  // Isolated Admin Mode (secondary Firebase app instance — 5 taps on logo)
  adminMode: boolean
  adminUser: User | null
  adminAuthLoading: boolean
  signInAdmin: (email: string, password: string) => Promise<void>
  signOutAdmin: () => Promise<void>

  // Navigation
  navigate: (next: NavigationState) => void
  openDrama: (dramaId: string, options?: { episodeId?: string; autoPlay?: boolean }) => void
  openCharacter: (characterId: string) => void

  // Drama CRUD (Admin + Firestore auto-sync)
  addDrama: (drama: Drama) => void
  updateDrama: (drama: Drama) => void
  deleteDrama: (dramaId: string) => void
  resetSeedData: () => void
  syncLocalDramasToFirestore: () => Promise<void>
  refreshDramasFromFirestore: () => Promise<void>

  // User interactions (synced per-user in Firestore when signed in + localStorage cache)
  getUserState: (dramaId: string) => UserDramaState
  setLibraryStatus: (dramaId: string, status: LibraryStatus) => void
  toggleLike: (dramaId: string) => void
  toggleCharacterLike: (characterId: string, characterName?: string) => void
  setUserRating: (dramaId: string, rating: number) => void
  markEpisodeWatched: (dramaId: string, episodeId: string, watched: boolean) => void
  saveEpisodeProgress: (progress: Omit<WatchProgress, 'percentage' | 'updatedAt'>) => void
  removeProgressItem: (dramaId: string) => void
  clearWatchHistory: () => void

  // Comments (general & per-episode)
  addComment: (dramaId: string, text: string, options?: { rating?: number; episodeId?: string }) => Promise<boolean>
  deleteComment: (commentId: string, isCloudComment?: boolean) => void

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
  isPlayerOpen: boolean
  setPlayerOpen: (open: boolean) => void
  notify: (type: ToastMessage['type'], title: string, description?: string) => void
  dismissToast: (id: string) => void
  clearToasts: () => void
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
    const sortParam = params.get('sort')
    const validSort: SortOption | undefined =
      sortParam === 'latest' || sortParam === 'rating' || sortParam === 'likes' || sortParam === 'views'
        ? sortParam
        : undefined
    return {
      route: 'explore',
      exploreGenre: params.get('genre') ?? undefined,
      exploreQuery: params.get('q') ?? undefined,
      exploreSort: validSort,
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
  if (pathParts[0] === 'ranking') {
    const modeParam = params.get('mode')
    return {
      route: 'ranking',
      rankingMode: modeParam === 'arab' ? 'arab' : 'global',
    }
  }
  if (pathParts[0] === 'library') {
    const tabParam = params.get('tab')
    const validTab: LibraryTab =
      tabParam === 'watchlist' ||
      tabParam === 'watching' ||
      tabParam === 'completed' ||
      tabParam === 'liked' ||
      tabParam === 'history'
        ? tabParam
        : 'watching'
    return { route: 'library', libraryTab: validTab }
  }
  if (pathParts[0] === 'seasons') return { route: 'seasons' }
  if (pathParts[0] === 'characters') return { route: 'characters' }
  if (pathParts[0] === 'character' && pathParts[1]) {
    return { route: 'character', characterId: decodeURIComponent(pathParts[1]) }
  }
  if (pathParts[0] === 'downloads') return { route: 'downloads' }
  if (pathParts[0] === 'recommendations') return { route: 'recommendations' }
  if (pathParts[0] === 'schedule') return { route: 'schedule' }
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
      if (nav.exploreSort) p.set('sort', nav.exploreSort)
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
      return nav.rankingMode === 'arab' ? '#/ranking?mode=arab' : '#/ranking?mode=global'
    case 'characters':
      return '#/characters'
    case 'character':
      return `#/character/${encodeURIComponent(nav.characterId ?? '')}`
    case 'library':
      return nav.libraryTab ? `#/library?tab=${nav.libraryTab}` : '#/library'
    case 'seasons':
      return '#/seasons'
    case 'downloads':
      return '#/downloads'
    case 'recommendations':
      return '#/recommendations'
    case 'schedule':
      return '#/schedule'
    case 'settings':
      return '#/settings'
  }
}

const LIKED_CHARS_STORAGE_KEY = 'sinodrama_liked_characters'

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [dramas, setDramas] = useState<Drama[]>(() => storageService.getDramas(SEED_DRAMAS))
  const [userStates, setUserStates] = useState<Record<string, UserDramaState>>(() =>
    storageService.getUserStates(SEED_USER_STATES),
  )
  const [likedCharacterIds, setLikedCharacterIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(LIKED_CHARS_STORAGE_KEY)
      const parsed = raw ? (JSON.parse(raw) as unknown) : []
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
    } catch {
      return []
    }
  })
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
  const [isPlayerOpen, setPlayerOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [firestoreStatus, setFirestoreStatus] = useState<FirestoreSyncStatus>('connecting')
  const [firestoreError, setFirestoreError] = useState<string | null>(null)

  // Viewer auth (default Firebase app)
  const [viewerUser, setViewerUser] = useState<User | null>(null)
  const [viewerAuthLoading, setViewerAuthLoading] = useState<boolean>(true)
  const [viewerAuthOpen, setViewerAuthOpen] = useState(false)
  const [viewerAuthReason, setViewerAuthReason] = useState<string | null>(null)

  // Isolated Admin auth (secondary Firebase app)
  const [adminUser, setAdminUser] = useState<User | null>(null)
  const [adminAuthLoading, setAdminAuthLoading] = useState<boolean>(true)
  const adminMode = Boolean(adminUser)

  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null)
  const confirmResolverRef = useRef<((value: boolean) => void) | null>(null)

  // Initialize Crashlytics, Analytics session tracking, and PWA install tracking once on startup
  useEffect(() => {
    initializeCrashReporting()
    void trackAppSession()
    const cleanupInstall = setupPwaInstallTracking()
    return () => {
      cleanupInstall()
    }
  }, [])

  // Persist liked characters locally
  useEffect(() => {
    try {
      window.localStorage.setItem(LIKED_CHARS_STORAGE_KEY, JSON.stringify(likedCharacterIds))
    } catch {
      // Ignore storage quota errors
    }
  }, [likedCharacterIds])

  // Viewer auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setViewerUser(user)
      setViewerAuthLoading(false)
      setCrashUserId(user?.uid ?? null)
      if (user) {
        const displayName = user.displayName?.trim() || 'مشاهد سينو دراما'
        void syncUserProfileToFirestore(user.uid, {
          displayName,
          photoURL: user.photoURL ?? undefined,
        })
        setSettings((prev) =>
          prev.userName === DEFAULT_SETTINGS.userName && displayName
            ? { ...prev, userName: displayName }
            : prev,
        )
      }
    })
    return () => unsubscribe()
  }, [])

  // Sync per-user library & watch history from Firestore when viewer is signed in
  useEffect(() => {
    if (!viewerUser) return
    const unsubLib = subscribeToUserLibrary(viewerUser.uid, (cloudStates) => {
      setUserStates((prev) => {
        if (Object.keys(cloudStates).length === 0) return prev
        return { ...prev, ...cloudStates }
      })
    })
    const unsubProg = subscribeToUserProgress(viewerUser.uid, (cloudProg) => {
      setWatchProgress((prev) => {
        if (Object.keys(cloudProg).length === 0) return prev
        return { ...prev, ...cloudProg }
      })
    })
    return () => {
      unsubLib()
      unsubProg()
    }
  }, [viewerUser])

  // Isolated Admin auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(adminAuth, (user) => {
      if (user && ADMIN_ALLOWED_EMAIL && user.email?.toLowerCase() !== ADMIN_ALLOWED_EMAIL) {
        void signOut(adminAuth)
        setAdminUser(null)
      } else {
        setAdminUser(user)
      }
      setAdminAuthLoading(false)
    })
    return () => unsubscribe()
  }, [])

  // Public real-time subscription to Firestore shared dramas catalog (no login required to read)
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

  // LocalStorage persistence cache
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

  // Hash navigation listener
  useEffect(() => {
    const onHashChange = () => setNav(parseHashToNav())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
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

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const clearToasts = useCallback(() => {
    setToasts([])
  }, [])

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      setToasts((prev) => [...prev.slice(-2), { id, type, title, description }])
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id))
      }, 2400)
    },
    [],
  )

  const navigate = useCallback((next: NavigationState) => {
    setNav(next)
    setDrawerOpen(false)
    const nextHash = navToHash(next)
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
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

  const openCharacter = useCallback(
    (characterId: string) => {
      navigate({ route: 'character', characterId })
    },
    [navigate],
  )

  const openViewerAuthModal = useCallback((reason?: string) => {
    setViewerAuthReason(reason ?? null)
    setViewerAuthOpen(true)
  }, [])

  const requireViewerAuth = useCallback(
    (reason: string): boolean => {
      if (!auth.currentUser) {
        openViewerAuthModal(reason)
        return false
      }
      return true
    },
    [openViewerAuthModal],
  )

  // Viewer Auth actions
  const signInViewer = useCallback(
    async (email: string, password: string): Promise<void> => {
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password)
        setViewerUser(cred.user)
        notify(
          'success',
          'مرحباً بك مجدداً!',
          cred.user.displayName || cred.user.email || undefined,
        )
      } catch (err) {
        throw new Error(formatFirebaseAuthError(err))
      }
    },
    [notify],
  )

  const signUpViewer = useCallback(
    async (email: string, password: string, displayName: string): Promise<void> => {
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password)
        await updateProfile(cred.user, { displayName: displayName.trim() })
        setViewerUser({ ...cred.user, displayName: displayName.trim() } as User)
        await syncUserProfileToFirestore(cred.user.uid, { displayName: displayName.trim() })
        setSettings((prev) => ({ ...prev, userName: displayName.trim() }))
        notify('success', 'تم إنشاء حسابك بنجاح!', `أهلاً بك يا ${displayName.trim()}`)
      } catch (err) {
        throw new Error(formatFirebaseAuthError(err))
      }
    },
    [notify],
  )

  const signInViewerWithGoogle = useCallback(async (): Promise<void> => {
    try {
      const cred = await signInWithPopup(auth, googleProvider)
      setViewerUser(cred.user)
      notify('success', 'تم تسجيل الدخول عبر Google', cred.user.displayName ?? undefined)
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err))
    }
  }, [notify])

  const signOutViewer = useCallback(async (): Promise<void> => {
    try {
      await signOut(auth)
      setViewerUser(null)
      notify('info', 'تم تسجيل الخروج من حسابك')
    } catch (err) {
      notify('error', 'تعذر تسجيل الخروج', formatFirebaseAuthError(err))
    }
  }, [notify])

  // Isolated Admin Auth actions
  const signInAdmin = useCallback(
    async (email: string, password: string): Promise<void> => {
      const cleanEmail = email.trim()
      try {
        const credential = await signInWithEmailAndPassword(adminAuth, cleanEmail, password)
        if (ADMIN_ALLOWED_EMAIL && credential.user.email?.toLowerCase() !== ADMIN_ALLOWED_EMAIL) {
          await signOut(adminAuth)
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
      await signOut(adminAuth)
      setAdminUser(null)
      notify('info', 'تم تسجيل خروج الأدمن')
    } catch (err) {
      notify('error', 'تعذر تسجيل خروج الأدمن', formatFirebaseAuthError(err))
    }
  }, [notify])

  const getUserState = useCallback(
    (dramaId: string): UserDramaState => userStates[dramaId] ?? createDefaultUserState(),
    [userStates],
  )

  const setLibraryStatus = useCallback(
    (dramaId: string, status: LibraryStatus) => {
      if (!requireViewerAuth('سجّل الدخول أو أنشئ حساباً لحفظ المسلسل في قائمتك ومزامنته عبر أجهزتك.')) {
        return
      }
      const nextState: UserDramaState = {
        ...(userStates[dramaId] ?? createDefaultUserState()),
        status,
        updatedAt: new Date().toISOString(),
      }
      setUserStates((prev) => ({ ...prev, [dramaId]: nextState }))
      if (auth.currentUser) {
        void saveUserDramaStateToFirestore(auth.currentUser.uid, dramaId, nextState)
      }
      const label =
        status === 'watching'
          ? 'تمت الإضافة إلى «أتابع حالياً»'
          : status === 'watchlist'
            ? 'تمت الإضافة إلى «قائمتي»'
            : status === 'completed'
              ? 'تم تحديد المسلسل كـ «مكتمل»'
              : 'تمت الإزالة من قائمتك'
      notify('success', label)
    },
    [notify, requireViewerAuth, userStates],
  )

  const toggleLike = useCallback(
    (dramaId: string) => {
      if (!requireViewerAuth('سجّل الدخول لتسجيل إعجابك ومزامنته مع حسابك.')) {
        return
      }
      const current = userStates[dramaId] ?? createDefaultUserState()
      const nowLiked = !current.liked
      const nextState: UserDramaState = {
        ...current,
        liked: nowLiked,
        updatedAt: new Date().toISOString(),
      }
      setUserStates((prev) => ({ ...prev, [dramaId]: nextState }))
      setDramas((prev) =>
        prev.map((d) =>
          d.id === dramaId
            ? { ...d, likesCount: Math.max(0, d.likesCount + (nowLiked ? 1 : -1)) }
            : d,
        ),
      )
      if (auth.currentUser) {
        void saveUserDramaStateToFirestore(auth.currentUser.uid, dramaId, nextState)
        void setDramaLikeInFirestore(dramaId, auth.currentUser.uid, nowLiked)
      }
      notify(nowLiked ? 'success' : 'info', nowLiked ? 'تم الإعجاب بالعمل ❤️' : 'تم إلغاء الإعجاب')
      trackEvent('like_drama', { drama_id: dramaId, liked: nowLiked })
    },
    [notify, requireViewerAuth, userStates],
  )

  const toggleCharacterLike = useCallback(
    (characterId: string, characterName?: string) => {
      const exists = likedCharacterIds.includes(characterId)
      const nowLiked = !exists
      setLikedCharacterIds((prev) =>
        exists ? prev.filter((id) => id !== characterId) : [...prev, characterId],
      )
      trackEvent('like_character', { character_id: characterId, liked: nowLiked })
      notify(
        nowLiked ? 'success' : 'info',
        nowLiked
          ? `تم الإعجاب بـ ${characterName || 'الممثل'} ❤️`
          : `تم إلغاء الإعجاب بـ ${characterName || 'الممثل'}`,
      )
    },
    [likedCharacterIds, notify],
  )

  const setUserRating = useCallback(
    (dramaId: string, rating: number) => {
      if (!requireViewerAuth('سجّل الدخول لحفظ تقييمك الشخصي ومزامنته عبر أجهزتك.')) {
        return
      }
      const clamped = Math.min(10, Math.max(1, Math.round(rating)))
      const nextState: UserDramaState = {
        ...(userStates[dramaId] ?? createDefaultUserState()),
        userRating: clamped,
        updatedAt: new Date().toISOString(),
      }
      setUserStates((prev) => ({ ...prev, [dramaId]: nextState }))
      if (auth.currentUser) {
        void saveUserDramaStateToFirestore(auth.currentUser.uid, dramaId, nextState)
      }
      trackEvent('rate_drama', { drama_id: dramaId, rating: clamped })
      notify('success', `تم حفظ تقييمك: ${clamped}/10`)
    },
    [notify, requireViewerAuth, userStates],
  )

  const markEpisodeWatched = useCallback(
    (dramaId: string, episodeId: string, watched: boolean) => {
      setUserStates((prev) => {
        const current = prev[dramaId] ?? createDefaultUserState()
        const set = new Set(current.watchedEpisodeIds)
        if (watched) set.add(episodeId)
        else set.delete(episodeId)
        const nextState: UserDramaState = {
          ...current,
          watchedEpisodeIds: Array.from(set),
          status: current.status === 'none' && watched ? 'watching' : current.status,
          updatedAt: new Date().toISOString(),
        }
        if (auth.currentUser) {
          void saveUserDramaStateToFirestore(auth.currentUser.uid, dramaId, nextState)
        }
        return { ...prev, [dramaId]: nextState }
      })
    },
    [],
  )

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
      if (auth.currentUser) {
        void saveUserProgressToFirestore(auth.currentUser.uid, entry)
      }
      if (percentage >= 90) {
        setUserStates((prev) => {
          const current = prev[input.dramaId] ?? createDefaultUserState()
          if (current.watchedEpisodeIds.includes(input.episodeId)) return prev
          const nextState: UserDramaState = {
            ...current,
            watchedEpisodeIds: [...current.watchedEpisodeIds, input.episodeId],
            status: current.status === 'none' ? 'watching' : current.status,
            updatedAt: new Date().toISOString(),
          }
          if (auth.currentUser) {
            void saveUserDramaStateToFirestore(auth.currentUser.uid, input.dramaId, nextState)
          }
          return { ...prev, [input.dramaId]: nextState }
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
      if (auth.currentUser) {
        void deleteUserProgressFromFirestore(auth.currentUser.uid, dramaId)
      }
      notify('info', 'تمت الإزالة من «آخر المشاهدات»')
    },
    [notify],
  )

  const clearWatchHistory = useCallback(() => {
    const ids = Object.keys(watchProgress)
    setWatchProgress({})
    storageService.clearWatchHistory()
    if (auth.currentUser && ids.length > 0) {
      void clearUserProgressInFirestore(auth.currentUser.uid, ids)
    }
    notify('info', 'تم مسح سجل المشاهدة بالكامل')
  }, [notify, watchProgress])

  // Admin Drama CRUD (strictly guarded by isolated adminAuth!)
  const addDrama = useCallback(
    (drama: Drama) => {
      if (!adminAuth.currentUser) {
        notify('error', 'مطلوب تسجيل دخول الأدمن', 'سجّل دخول الأدمن أولاً لإضافة المسلسلات.')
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
      if (!adminAuth.currentUser) {
        notify('error', 'مطلوب تسجيل دخول الأدمن', 'سجّل دخول الأدمن أولاً لتعديل المسلسلات.')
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
      if (!adminAuth.currentUser) {
        notify('error', 'مطلوب تسجيل دخول الأدمن', 'سجّل دخول الأدمن أولاً لحذف المسلسلات.')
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
    if (!adminAuth.currentUser) {
      notify('error', 'مطلوب تسجيل دخول الأدمن', 'سجّل دخول الأدمن أولاً لرفع المسلسلات.')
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
    async (
      dramaId: string,
      text: string,
      options?: { rating?: number; episodeId?: string },
    ): Promise<boolean> => {
      if (!requireViewerAuth('سجّل الدخول أو أنشئ حساباً لنشر تعليقك وربطه بحسابك.')) {
        return false
      }
      const trimmed = text.trim()
      if (!trimmed) return false
      const user = auth.currentUser
      const author =
        user?.displayName?.trim() || settings.userName.trim() || 'مشاهد سينو دراما'
      const newComment: UserComment = {
        id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        dramaId,
        episodeId: options?.episodeId,
        uid: user?.uid,
        author,
        authorPhoto: user?.photoURL ?? undefined,
        text: trimmed,
        rating: options?.rating,
        createdAt: new Date().toISOString(),
      }
      setComments((prev) => [newComment, ...prev])
      if (user) {
        try {
          await addCommentToFirestore(newComment)
        } catch {
          notify('warning', 'حُفظ تعليقك محلياً فقط — تعذرت مزامنته مع Firestore حالياً')
        }
      }
      notify('success', options?.episodeId ? 'تم نشر تعليقك على الحلقة' : 'تم نشر تعليقك بنجاح')
      return true
    },
    [notify, requireViewerAuth, settings.userName],
  )

  const deleteComment = useCallback(
    (commentId: string, isCloudComment?: boolean) => {
      const target = comments.find((c) => c.id === commentId)
      const isOwnComment = Boolean(auth.currentUser && target?.uid === auth.currentUser.uid)
      const useAdminDb = Boolean(adminAuth.currentUser && !isOwnComment)
      setComments((prev) => prev.filter((c) => c.id !== commentId))
      if (isCloudComment && (auth.currentUser || adminAuth.currentUser)) {
        void deleteCommentFromFirestore(commentId, useAdminDb).catch((err) => {
          notify(
            'warning',
            'تعذر حذف التعليق من السحابة',
            err instanceof Error ? err.message : undefined,
          )
        })
      }
      notify('info', 'تم حذف التعليق')
    },
    [comments, notify],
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
      if (!adminAuth.currentUser) {
        notify('error', 'مطلوب تسجيل دخول الأدمن', 'سجّل دخول الأدمن أولاً لاستيراد بيانات الموقع.')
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
      if (!adminAuth.currentUser) {
        notify('error', 'مطلوب تسجيل دخول الأدمن', 'سجّل دخول الأدمن أولاً لاستيراد المسلسلات من CSV.')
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
      likedCharacterIds,
      watchProgress,
      comments,
      settings,
      nav,
      toasts,
      searchHistory,
      firestoreStatus,
      firestoreError,
      drawerOpen,
      setDrawerOpen,
      viewerUser,
      viewerAuthLoading,
      signInViewer,
      signUpViewer,
      signInViewerWithGoogle,
      signOutViewer,
      openViewerAuthModal,
      adminMode,
      adminUser,
      adminAuthLoading,
      signInAdmin,
      signOutAdmin,
      navigate,
      openDrama,
      openCharacter,
      addDrama,
      updateDrama,
      deleteDrama,
      resetSeedData,
      syncLocalDramasToFirestore,
      refreshDramasFromFirestore,
      getUserState,
      setLibraryStatus,
      toggleLike,
      toggleCharacterLike,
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
      isPlayerOpen,
      setPlayerOpen,
      notify,
      dismissToast,
      clearToasts,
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
      clearToasts,
      clearWatchHistory,
      comments,
      confirm,
      deleteComment,
      deleteDrama,
      dismissToast,
      dramas,
      drawerOpen,
      firestoreError,
      firestoreStatus,
      getUserState,
      importBackup,
      importPersonalBackup,
      isPlayerOpen,
      likedCharacterIds,
      markEpisodeWatched,
      mergeDramas,
      nav,
      navigate,
      notify,
      openCharacter,
      openDrama,
      openViewerAuthModal,
      refreshDramasFromFirestore,
      removeProgressItem,
      resetSeedData,
      saveEpisodeProgress,
      searchHistory,
      setLibraryStatus,
      setUserRating,
      settings,
      signInAdmin,
      signInViewer,
      signInViewerWithGoogle,
      signOutAdmin,
      signOutViewer,
      signUpViewer,
      syncLocalDramasToFirestore,
      toasts,
      toggleCharacterLike,
      toggleLike,
      updateDrama,
      updateSettings,
      updateSubtitleStyle,
      userStates,
      viewerAuthLoading,
      viewerUser,
      watchProgress,
    ],
  )

  return (
    <AppContext.Provider value={value}>
      {children}
      <UserAuthModal
        open={viewerAuthOpen}
        reason={viewerAuthReason}
        onClose={() => {
          setViewerAuthOpen(false)
          setViewerAuthReason(null)
        }}
        onSignIn={signInViewer}
        onSignUp={signUpViewer}
        onGoogleSignIn={signInViewerWithGoogle}
      />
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
