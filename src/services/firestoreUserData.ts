import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore'
import type { Unsubscribe } from 'firebase/firestore'
import type { UserComment, UserDramaState, WatchProgress } from '../types'
import { adminDb, db, logFirestoreError, OperationType } from './firebase'

export const USERS_COLLECTION = 'users'
export const COMMENTS_COLLECTION = 'comments'
export const DRAMA_LIKES_COLLECTION = 'dramaLikes'
export const DRAMA_STATS_COLLECTION = 'dramaStats'

function toIsoString(val: unknown): string {
  if (typeof val === 'string' && val.length > 0) return val
  if (val instanceof Timestamp) return val.toDate().toISOString()
  if (
    val !== null &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate?: unknown }).toDate === 'function'
  ) {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString()
    } catch {
      return new Date().toISOString()
    }
  }
  return new Date().toISOString()
}

export async function syncUserProfileToFirestore(
  uid: string,
  profile: { displayName: string; photoURL?: string },
): Promise<void> {
  try {
    await setDoc(
      doc(db, USERS_COLLECTION, uid),
      {
        uid,
        displayName: profile.displayName.slice(0, 80),
        ...(profile.photoURL ? { photoURL: profile.photoURL.slice(0, 1024) } : {}),
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    )
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `${USERS_COLLECTION}/${uid}`)
  }
}

export function subscribeToUserLibrary(
  uid: string,
  onData: (states: Record<string, UserDramaState>) => void,
): Unsubscribe {
  const ref = collection(db, USERS_COLLECTION, uid, 'library')
  return onSnapshot(
    ref,
    (snap) => {
      const next: Record<string, UserDramaState> = {}
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>
        next[docSnap.id] = {
          status:
            d.status === 'watchlist' ||
            d.status === 'watching' ||
            d.status === 'completed' ||
            d.status === 'none'
              ? d.status
              : 'none',
          liked: Boolean(d.liked),
          userRating: typeof d.userRating === 'number' ? d.userRating : undefined,
          watchedEpisodeIds: Array.isArray(d.watchedEpisodeIds)
            ? (d.watchedEpisodeIds as string[])
            : [],
          updatedAt: toIsoString(d.updatedAt),
        }
      })
      onData(next)
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, `${USERS_COLLECTION}/${uid}/library`)
    },
  )
}

export async function saveUserDramaStateToFirestore(
  uid: string,
  dramaId: string,
  state: UserDramaState,
): Promise<void> {
  const path = `${USERS_COLLECTION}/${uid}/library/${dramaId}`
  try {
    const payload: Record<string, unknown> = {
      status: state.status,
      liked: state.liked,
      watchedEpisodeIds: state.watchedEpisodeIds.slice(0, 500),
      updatedAt: state.updatedAt,
    }
    if (typeof state.userRating === 'number') {
      payload.userRating = Math.min(100, Math.max(1, Math.round(state.userRating)))
    }
    await setDoc(doc(db, USERS_COLLECTION, uid, 'library', dramaId), payload)
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, path)
  }
}

export function subscribeToUserProgress(
  uid: string,
  onData: (progress: Record<string, WatchProgress>) => void,
): Unsubscribe {
  const ref = collection(db, USERS_COLLECTION, uid, 'progress')
  return onSnapshot(
    ref,
    (snap) => {
      const next: Record<string, WatchProgress> = {}
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>
        if (typeof d.episodeId === 'string') {
          next[docSnap.id] = {
            dramaId: docSnap.id,
            episodeId: d.episodeId,
            episodeNumber: typeof d.episodeNumber === 'number' ? d.episodeNumber : 1,
            currentTime: typeof d.currentTime === 'number' ? d.currentTime : 0,
            duration: typeof d.duration === 'number' ? d.duration : 0,
            percentage: typeof d.percentage === 'number' ? d.percentage : 0,
            updatedAt: toIsoString(d.updatedAt),
          }
        }
      })
      onData(next)
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, `${USERS_COLLECTION}/${uid}/progress`)
    },
  )
}

export async function saveUserProgressToFirestore(
  uid: string,
  progress: WatchProgress,
): Promise<void> {
  const path = `${USERS_COLLECTION}/${uid}/progress/${progress.dramaId}`
  try {
    const safeDuration = Math.min(86400, Math.max(0, Math.round(progress.duration)))
    const safeCurrent = Math.min(86400, Math.max(0, Math.round(progress.currentTime)))
    await setDoc(doc(db, USERS_COLLECTION, uid, 'progress', progress.dramaId), {
      dramaId: progress.dramaId,
      episodeId: progress.episodeId.slice(0, 120),
      episodeNumber: Math.min(2000, Math.max(1, Math.round(progress.episodeNumber))),
      currentTime: safeCurrent,
      duration: safeDuration,
      percentage: Math.min(100, Math.max(0, Math.round(progress.percentage))),
      updatedAt: progress.updatedAt,
    })
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, path)
  }
}

export async function deleteUserProgressFromFirestore(
  uid: string,
  dramaId: string,
): Promise<void> {
  try {
    await deleteDoc(doc(db, USERS_COLLECTION, uid, 'progress', dramaId))
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `${USERS_COLLECTION}/${uid}/progress/${dramaId}`)
  }
}

export async function clearUserProgressInFirestore(
  uid: string,
  dramaIds: string[],
): Promise<void> {
  if (dramaIds.length === 0) return
  try {
    const CHUNK_SIZE = 400
    for (let i = 0; i < dramaIds.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db)
      for (const id of dramaIds.slice(i, i + CHUNK_SIZE)) {
        batch.delete(doc(db, USERS_COLLECTION, uid, 'progress', id))
      }
      await batch.commit()
    }
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `${USERS_COLLECTION}/${uid}/progress`)
  }
}

export function subscribeToDramaComments(
  dramaId: string,
  onData: (comments: UserComment[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, COMMENTS_COLLECTION),
    where('dramaId', '==', dramaId),
    limit(100),
  )
  return onSnapshot(
    q,
    (snap) => {
      const list: UserComment[] = []
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>
        if (typeof d.text === 'string' && typeof d.author === 'string') {
          list.push({
            id: docSnap.id,
            dramaId: typeof d.dramaId === 'string' ? d.dramaId : dramaId,
            episodeId: typeof d.episodeId === 'string' && d.episodeId ? d.episodeId : undefined,
            uid: typeof d.uid === 'string' ? d.uid : undefined,
            author: d.author,
            authorPhoto: typeof d.authorPhoto === 'string' ? d.authorPhoto : undefined,
            text: d.text,
            rating: typeof d.rating === 'number' ? d.rating : undefined,
            createdAt: toIsoString(d.createdAt),
          })
        }
      })
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      onData(list)
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, COMMENTS_COLLECTION)
    },
  )
}

export async function addCommentToFirestore(comment: UserComment): Promise<void> {
  if (!comment.uid) return
  const safeId = comment.id.slice(0, 120)
  const payload: Record<string, unknown> = {
    id: safeId,
    dramaId: comment.dramaId.slice(0, 120),
    uid: comment.uid,
    author: comment.author.slice(0, 80),
    text: comment.text.slice(0, 1500),
    createdAt: serverTimestamp(),
  }
  if (comment.episodeId) payload.episodeId = comment.episodeId.slice(0, 120)
  if (comment.authorPhoto) payload.authorPhoto = comment.authorPhoto.slice(0, 1024)
  if (typeof comment.rating === 'number') {
    payload.rating = Math.min(100, Math.max(1, Math.round(comment.rating)))
  }
  try {
    await setDoc(doc(db, COMMENTS_COLLECTION, safeId), payload)
  } catch (err) {
    const msg = logFirestoreError(err, OperationType.CREATE, `${COMMENTS_COLLECTION}/${safeId}`)
    throw new Error(msg)
  }
}

/**
 * Deletes a comment using the isolated admin Firestore instance when moderating as admin,
 * or the viewer Firestore instance when deleting the viewer's own comment.
 */
export async function deleteCommentFromFirestore(
  commentId: string,
  useAdminDb = false,
): Promise<void> {
  const client = useAdminDb ? adminDb : db
  try {
    await deleteDoc(doc(client, COMMENTS_COLLECTION, commentId))
  } catch (err) {
    const msg = logFirestoreError(err, OperationType.DELETE, `${COMMENTS_COLLECTION}/${commentId}`)
    throw new Error(msg)
  }
}

/**
 * Listens to the single lightweight aggregate counter doc (`/dramaStats/{dramaId}`)
 * instead of downloading every user's like document (no UID enumeration, 1 read per update).
 */
export function subscribeToDramaLikesCount(
  dramaId: string,
  onCount: (count: number) => void,
): Unsubscribe {
  const ref = doc(db, DRAMA_STATS_COLLECTION, dramaId)
  return onSnapshot(
    ref,
    (snap) => {
      const data = snap.data() as { likesCount?: unknown } | undefined
      onCount(typeof data?.likesCount === 'number' ? Math.max(0, data.likesCount) : 0)
    },
    (err) => {
      logFirestoreError(err, OperationType.GET, `${DRAMA_STATS_COLLECTION}/${dramaId}`)
    },
  )
}

/**
 * Atomically toggles the user's private like marker and updates the aggregate counter.
 */
export async function setDramaLikeInFirestore(
  dramaId: string,
  uid: string,
  liked: boolean,
): Promise<void> {
  const likeRef = doc(db, DRAMA_LIKES_COLLECTION, dramaId, 'users', uid)
  const statsRef = doc(db, DRAMA_STATS_COLLECTION, dramaId)
  try {
    await runTransaction(db, async (tx) => {
      const likeSnap = await tx.get(likeRef)
      const statsSnap = await tx.get(statsRef)
      const currentCount =
        statsSnap.exists() && typeof statsSnap.data().likesCount === 'number'
          ? Math.max(0, statsSnap.data().likesCount as number)
          : 0

      if (liked && !likeSnap.exists()) {
        tx.set(likeRef, { uid, liked: true, createdAt: serverTimestamp() })
        if (statsSnap.exists()) {
          tx.update(statsRef, { likesCount: currentCount + 1 })
        } else {
          tx.set(statsRef, { dramaId, likesCount: 1 })
        }
      } else if (!liked && likeSnap.exists()) {
        tx.delete(likeRef)
        if (statsSnap.exists()) {
          tx.update(statsRef, { likesCount: Math.max(0, currentCount - 1) })
        }
      }
    })
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `${DRAMA_LIKES_COLLECTION}/${dramaId}/users/${uid}`)
  }
}
