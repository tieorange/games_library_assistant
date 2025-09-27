import { db, withTx } from '../db/db'
import type { Game } from '../../domain/types'
import type { GameRow } from '../db/schema'

export const gamesRepo = {
  async upsertMany(games: Game[]) {
    const now = Date.now()
    await withTx('rw', async () => {
      await db.games.bulkPut(games.map(g => ({ id: g.id, game: g, updatedAt: now } as GameRow)))
    })
  },
  async getAll(): Promise<Game[]> {
    const rows = await db.games.toArray()
    return rows.map((r: GameRow) => r.game)
  },
  async getById(id: string): Promise<Game | undefined> {
    const row = await db.games.get(id)
    return row?.game
  },
  async clear() {
    await withTx('rw', async () => {
      await db.games.clear()
    })
  },
  async count(): Promise<number> {
    return db.games.count()
  },
}