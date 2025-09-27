import { db, withTx } from '../db/db'
import type { Game } from '../../domain/types'
import type { GameRow } from '../db/schema'

export default class GamesRepository {
  constructor(private readonly _db = db) {}

  async upsertMany(games: Game[]) {
    const now = Date.now()
    await withTx('rw', async () => {
      await db.games.bulkPut(games.map(g => ({ id: g.id, game: g, updatedAt: now } as GameRow)))
    })
  }

  async getById(id: string): Promise<Game | undefined> {
    const row = await db.games.get(id)
    return row?.game
  }

  // Compatibility helper still used in existing code paths
  async getAll(): Promise<Game[]> {
    const rows = await db.games.toArray()
    return rows.map((r: GameRow) => r.game)
  }

  async listAllIds(): Promise<string[]> {
    const rows = await db.games.toArray()
    return rows.map((r: GameRow) => r.id)
  }

  async listPaged(offset = 0, limit = 50): Promise<Game[]> {
    const rows = await db.games.offset(offset).limit(limit).toArray()
    return rows.map((r: GameRow) => r.game)
  }

  async clear(): Promise<void> {
    await withTx('rw', async () => {
      await db.games.clear()
    })
  }

  async count(): Promise<number> {
    return db.games.count()
  }
}

// Transitional named instance to keep current imports working
export const gamesRepo = new GamesRepository(db)