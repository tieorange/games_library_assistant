import { db, withTx } from '../db/db'
import type { EmbeddingRow } from '../db/schema'

export default class EmbeddingsRepository {
  constructor(private readonly _db = db) {}

  // New API
  async bulkUpsert(rows: EmbeddingRow[]) {
    await withTx('rw', async () => {
      await db.embeddings.bulkPut(rows)
    })
  }

  async bulkGetByIds(ids: string[]): Promise<EmbeddingRow[]> {
    const rows = await db.embeddings.bulkGet(ids)
    return rows.filter(Boolean) as EmbeddingRow[]
  }

  async getByGameId(id: string): Promise<EmbeddingRow | undefined> {
    return db.embeddings.get(id)
  }

  async listAllVectors(): Promise<EmbeddingRow[]> {
    return db.embeddings.toArray()
  }

  async count(): Promise<number> {
    return db.embeddings.count()
  }

  async clear(): Promise<void> {
    await withTx('rw', async () => {
      await db.embeddings.clear()
    })
  }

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

  // Compatibility API (for existing modules)
  async upsertMany(rows: EmbeddingRow[]) { return this.bulkUpsert(rows) }
  async getByGameIds(ids: string[]) { return this.bulkGetByIds(ids) }
  async getById(id: string) { return this.getByGameId(id) }
  async getAll(): Promise<EmbeddingRow[]> { return this.listAllVectors() }
}

// Transitional named instance to keep current imports working
export const embeddingsRepo = new EmbeddingsRepository(db)