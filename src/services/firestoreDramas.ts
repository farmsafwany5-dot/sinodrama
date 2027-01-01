import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
} from 'firebase/firestore'
import type { Unsubscribe } from 'firebase/firestore'
import type { Drama, DramaSeason } from '../types'
import { adminAuth, adminDb, db, logFirestoreError, OperationType } from './firebase'

export const DRAMAS_COLLECTION = 'dramas'

function assertAdminAuthenticated(): void {
  if (!adminAuth.currentUser) {
    throw new Error('يجب تسجيل دخول الأدمن عبر Firebase Auth قبل تعديل أو حذف المسلسلات في Firestore.')
  }
}

const OPTIONAL_DRAMA_FIELDS = new Set([
  'originalTitle',
  'featured',
  'isShortDrama',
  'updatedAt',
  'mediaType',
  'episodeDurationMinutes',
  'sourceMaterial',
  'season',
  'releaseDay',
  'arabRating',
  'relatedIds',
])

/**
 * Recursively remove undefined values (and null for optional top-level drama fields)
 * because Cloud Firestore rejects undefined fields and strict rules reject null optionals.
 */
function stripUndefined<T>(value: T, isTopLevelDrama = false): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item, false)) as unknown as T
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val === undefined) continue
      if (isTopLevelDrama && val === null && OPTIONAL_DRAMA_FIELDS.has(key)) continue
      out[key] = stripUndefined(val, false)
    }
    return out as T
  }
  return value
}

function buildDramaPayload(drama: Drama, updatedAt: string): Record<string, unknown> {
  const titleAr = (drama.titleAr || drama.titleEn || 'بدون عنوان').trim()
  const titleEn = (drama.titleEn || drama.titleAr || 'Untitled').trim()
  return stripUndefined(
    {
      ...drama,
      titleAr,
      titleEn,
      year: Math.round(drama.year || 2025),
      totalEpisodes: Math.max(0, Math.round(drama.totalEpisodes || 0)),
      likesCount: Math.max(0, Math.round(drama.likesCount || 0)),
      viewsCount: Math.max(0, Math.round(drama.viewsCount || 0)),
      introStartSeconds: Math.max(0, Math.round(drama.introStartSeconds ?? 0)),
      introEndSeconds: Math.max(0, Math.round(drama.introEndSeconds ?? 90)),
      platform: (drama.platform || 'أخرى').trim(),
      updatedAt,
    },
    true,
  ) as unknown as Record<string, unknown>
}

function normalizeDocToDrama(id: string, data: Record<string, unknown>): Drama {
  const seasonVal =
    data.season === 'winter' ||
    data.season === 'spring' ||
    data.season === 'summer' ||
    data.season === 'fall'
      ? (data.season as DramaSeason)
      : undefined
  return {
    id: typeof data.id === 'string' && data.id ? data.id : id,
    titleAr: typeof data.titleAr === 'string' ? data.titleAr : '',
    titleEn: typeof data.titleEn === 'string' ? data.titleEn : '',
    originalTitle: typeof data.originalTitle === 'string' ? data.originalTitle : undefined,
    year: typeof data.year === 'number' ? data.year : 2025,
    totalEpisodes: typeof data.totalEpisodes === 'number' ? data.totalEpisodes : 1,
    mediaType:
      data.mediaType === 'movie' || data.mediaType === 'series' ? data.mediaType : undefined,
    episodeDurationMinutes:
      typeof data.episodeDurationMinutes === 'number' ? data.episodeDurationMinutes : undefined,
    sourceMaterial: typeof data.sourceMaterial === 'string' ? data.sourceMaterial : undefined,
    season: seasonVal,
    releaseDay: typeof data.releaseDay === 'string' ? data.releaseDay : undefined,
    status:
      data.status === 'ongoing' || data.status === 'completed' || data.status === 'upcoming'
        ? data.status
        : 'ongoing',
    genres: Array.isArray(data.genres) ? (data.genres as string[]) : ['رومانسي'],
    platform: typeof data.platform === 'string' ? data.platform : 'iQIYI',
    rating: typeof data.rating === 'number' ? data.rating : 85,
    arabRating: typeof data.arabRating === 'number' ? data.arabRating : undefined,
    likesCount: typeof data.likesCount === 'number' ? data.likesCount : 0,
    viewsCount: typeof data.viewsCount === 'number' ? data.viewsCount : 0,
    poster: typeof data.poster === 'string' ? data.poster : '/images/blue-moon.jpg',
    backdrop: typeof data.backdrop === 'string' ? data.backdrop : '/images/blue-moon.jpg',
    synopsis: typeof data.synopsis === 'string' ? data.synopsis : '',
    cast: Array.isArray(data.cast) ? (data.cast as Drama['cast']) : [],
    relatedIds: Array.isArray(data.relatedIds) ? (data.relatedIds as string[]) : undefined,
    featured: Boolean(data.featured),
    isShortDrama: Boolean(data.isShortDrama),
    introStartSeconds: typeof data.introStartSeconds === 'number' ? data.introStartSeconds : 0,
    introEndSeconds: typeof data.introEndSeconds === 'number' ? data.introEndSeconds : 90,
    episodes: Array.isArray(data.episodes) ? (data.episodes as Drama['episodes']) : [],
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString(),
  }
}

function sortDramas(list: Drama[]): Drama[] {
  return [...list].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
}

/**
 * Real-time subscription to the Firestore `dramas` collection.
 */
export function subscribeToDramas(
  onData: (dramas: Drama[]) => void,
  onError: (friendlyMessage: string) => void,
): Unsubscribe {
  const colRef = collection(db, DRAMAS_COLLECTION)
  return onSnapshot(
    colRef,
    (snapshot) => {
      const list: Drama[] = []
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Record<string, unknown>
        if (data && (data.titleAr || data.titleEn)) {
          list.push(normalizeDocToDrama(docSnap.id, data))
        }
      })
      onData(sortDramas(list))
    },
    (err) => {
      const msg = logFirestoreError(err, OperationType.LIST, DRAMAS_COLLECTION)
      onError(msg)
    },
  )
}

/**
 * One-shot fetch of all dramas from Firestore (useful for manual refresh).
 */
export async function fetchDramasFromFirestore(): Promise<Drama[]> {
  try {
    const snap = await getDocs(collection(db, DRAMAS_COLLECTION))
    const list: Drama[] = []
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>
      if (data && (data.titleAr || data.titleEn)) {
        list.push(normalizeDocToDrama(docSnap.id, data))
      }
    })
    return sortDramas(list)
  } catch (err) {
    const msg = logFirestoreError(err, OperationType.LIST, DRAMAS_COLLECTION)
    throw new Error(msg)
  }
}

/**
 * Create or overwrite a single drama document in Firestore.
 */
export async function saveDramaToFirestore(drama: Drama): Promise<void> {
  assertAdminAuthenticated()
  const path = `${DRAMAS_COLLECTION}/${drama.id}`
  try {
    const payload = buildDramaPayload(drama, new Date().toISOString())
    await setDoc(doc(adminDb, DRAMAS_COLLECTION, drama.id), payload)
  } catch (err) {
    const msg = logFirestoreError(err, OperationType.WRITE, path)
    throw new Error(msg)
  }
}

/**
 * Delete a single drama document from Firestore.
 */
export async function deleteDramaFromFirestore(dramaId: string): Promise<void> {
  assertAdminAuthenticated()
  const path = `${DRAMAS_COLLECTION}/${dramaId}`
  try {
    await deleteDoc(doc(adminDb, DRAMAS_COLLECTION, dramaId))
  } catch (err) {
    const msg = logFirestoreError(err, OperationType.DELETE, path)
    throw new Error(msg)
  }
}

/**
 * Batch upload multiple dramas to Firestore (used for initial seeding or bulk import).
 * Splits safely into chunks of 400 to respect Firestore's 500-op batch limit.
 */
export async function batchSaveDramasToFirestore(dramas: Drama[]): Promise<void> {
  assertAdminAuthenticated()
  if (dramas.length === 0) return
  try {
    const CHUNK_SIZE = 400
    for (let i = 0; i < dramas.length; i += CHUNK_SIZE) {
      const chunk = dramas.slice(i, i + CHUNK_SIZE)
      const batch = writeBatch(adminDb)
      const now = new Date().toISOString()
      for (const drama of chunk) {
        const ref = doc(adminDb, DRAMAS_COLLECTION, drama.id)
        batch.set(ref, buildDramaPayload(drama, now))
      }
      await batch.commit()
    }
  } catch (err) {
    const msg = logFirestoreError(err, OperationType.WRITE, DRAMAS_COLLECTION)
    throw new Error(msg)
  }
}
