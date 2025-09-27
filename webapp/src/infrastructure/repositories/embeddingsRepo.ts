import { db, withTx } from '../db/db'
import type { EmbeddingRow } from '../db/schema'

export const embeddingsRepo = {
  async upsertMany(rows: EmbeddingRow[]) {
    await withTx('rw', async () => {
      await db.embeddings.bulkPut(rows)
    })
  },
  async getByGameIds(ids: string[]): Promise<EmbeddingRow[]> {
    const rows = await db.embeddings.bulkGet(ids)
    return (rows.filter(Boolean) as EmbeddingRow[])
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
  async clear() {
    await withTx('rw', async () => {
      await db.embeddings.clear()
    })
  },
  async count(): Promise<number> { return db.embeddings.count() },

  // Determine which gameIds need embeddings because they are missing or stale (text changed or model changed)
  async findMissingOrStale(textHashes: Map<string, string>, model?: string): Promise<string[]> {
    const ids = Array.from(textHashes.keys())
    const rows = await db.embeddings.bulkGet(ids)
    const out: string[] = []
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i]
      const row = rows[i] as EmbeddingRow | undefined
      const expectedHash = textHashes.get(id)!
      if (!row || row.textHash !== expectedHash || (model && row.model !== model)) {
        out.push(id)
      }
    }
    return out
  }
}