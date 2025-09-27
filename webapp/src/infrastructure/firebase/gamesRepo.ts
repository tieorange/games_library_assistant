import type { Game, GameDetails, Players } from '../../domain/types'
import { ensureFirebaseApp } from './initFirebase'
import { getFirestore, collection, getDocs, writeBatch, doc } from 'firebase/firestore'

const BATCH_LIMIT = 450

function getDb() {
  return getFirestore(ensureFirebaseApp())
}

function gamesCollection(uid: string) {
  return collection(getDb(), 'users', uid, 'games')
}

function sanitizeGame(game: Game): Record<string, unknown> {
  return JSON.parse(JSON.stringify(game))
}

function coerceArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

function coercePlayers(value: unknown): Players | undefined {
  if (!value || typeof value !== 'object') return undefined
  const src = value as Record<string, unknown>
  const players: Players = {}
  if (typeof src.min === 'number') players.min = src.min
  if (typeof src.max === 'number') players.max = src.max
  if (typeof src.mode === 'string') players.mode = src.mode as Players['mode']
  return Object.keys(players).length > 0 ? players : undefined
}

function coerceDetails(value: unknown): GameDetails | undefined {
  if (!value || typeof value !== 'object') return undefined
  const src = value as Record<string, unknown>
  const details: GameDetails = {}
  if (typeof src.shortDescription === 'string') details.shortDescription = src.shortDescription
  const genres = coerceArray<string>(src.genres)
  if (genres.length) details.genres = genres
  const features = coerceArray<string>(src.features)
  if (features.length) details.features = features
  const players = coercePlayers(src.players)
  if (players) details.players = players
  return Object.keys(details).length > 0 ? details : undefined
}

export default class FirebaseGamesRepository {
  async listAll(uid: string): Promise<Game[]> {
    const snap = await getDocs(gamesCollection(uid))
    return snap.docs.map(d => {
      const data = d.data() as Record<string, unknown>
      const tags = coerceArray<string>(data.tags)
      return {
        ...(data as Game),
        id: d.id,
        tags,
        details: coerceDetails(data.details),
      }
    })
  }

  async replaceAll(uid: string, games: Game[]): Promise<void> {
    const col = gamesCollection(uid)
    const existingSnap = await getDocs(col)
    const existingIds = new Set(existingSnap.docs.map(d => d.id))
    const ops: Array<{ type: 'set'; id: string; data: Record<string, unknown> } | { type: 'delete'; id: string }> = []

    for (const game of games) {
      ops.push({ type: 'set', id: game.id, data: sanitizeGame(game) })
      existingIds.delete(game.id)
    }
    for (const id of existingIds) {
      ops.push({ type: 'delete', id })
    }

    for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
      const batch = writeBatch(getDb())
      const chunk = ops.slice(i, i + BATCH_LIMIT)
      for (const op of chunk) {
        const ref = doc(col, op.id)
        if (op.type === 'set') batch.set(ref, op.data)
        else batch.delete(ref)
      }
      await batch.commit()
    }

  }

  async clearAll(uid: string): Promise<void> {
    const col = gamesCollection(uid)
    const snap = await getDocs(col)
    const ids = snap.docs.map(d => d.id)
    for (let i = 0; i < ids.length; i += BATCH_LIMIT) {
      const chunk = ids.slice(i, i + BATCH_LIMIT)
      const batch = writeBatch(getDb())
      for (const id of chunk) {
        batch.delete(doc(col, id))
      }
      await batch.commit()
    }
  }
}
