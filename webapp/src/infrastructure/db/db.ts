import Dexie, { Table } from 'dexie'
import { DB_NAME, DB_VERSION } from './schema'
import type { GameRow } from './schema'
import type { EmbeddingRow } from './schema'
import type { SettingsRow } from './schema'

export class AppDB extends Dexie {
  games!: Table<GameRow, string>
  embeddings!: Table<EmbeddingRow, string> // key is gameId
  settings!: Table<SettingsRow, string>

  constructor() {
    super(DB_NAME)
    this.version(DB_VERSION)
      .stores({
        games: 'id, updatedAt',
        embeddings: 'gameId, model, updatedAt, textHash',
        settings: 'id'
      })
      // No-op upgrade hook to make future schema evolution safer (prevents implicit data loss)
      .upgrade(() => {
        // intentionally empty
      })
  }
}

export const db = new AppDB()

/**
 * Safe transaction helper to ensure consistent error mapping and avoid partial writes.
 */
export async function withTx<R>(mode: 'rw' | 'r', fn: () => Promise<R>): Promise<R> {
  try {
    // @ts-ignore - dexie typing is shimmed
    return await (db as any).transaction(mode, [db.games, db.embeddings, db.settings], fn)
  } catch (e: any) {
    const err = new Error('Database transaction failed')
    ;(err as any).cause = e
    ;(err as any).name = 'DBTransactionError'
    throw err
  }
}