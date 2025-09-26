import { db } from '../db/db'
import type { EmbeddingRow } from '../db/schema'

export const embeddingsRepo = {
  async upsertMany(rows: EmbeddingRow[]) {
    await db.embeddings.bulkPut(rows)
  },
  async getByGameIds(ids: string[]): Promise<EmbeddingRow[]> {
    const found: EmbeddingRow[] = []
    for (const id of ids) {
      const row = await db.embeddings.get(id)
      if (row) found.push(row)
    }
    return found
  },
  async getAll(): Promise<EmbeddingRow[]> {
    return db.embeddings.toArray()
  },
  async getAllVectors(): Promise<EmbeddingRow[]> {
    return db.embeddings.toArray()
  },
  async getById(id: string) {
    return db.embeddings.get(id)
  },
  async clear() { await db.embeddings.clear() },
  async count(): Promise<number> { return db.embeddings.count() },
}