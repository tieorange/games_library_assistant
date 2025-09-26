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
    this.version(DB_VERSION).stores({
      games: 'id, updatedAt',
      embeddings: 'gameId, model, updatedAt, textHash',
      settings: 'id'
    })
  }
}

export const db = new AppDB()