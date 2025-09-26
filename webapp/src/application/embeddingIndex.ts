import { embeddingsRepo } from '../infrastructure/repositories/embeddingsRepo'
import { settingsRepo } from '../infrastructure/repositories/settingsRepo'
import { embedTexts } from '../infrastructure/openai/client'
import type { EmbeddingRow } from '../infrastructure/db/schema'

export async function computeEmbeddingsForTexts(pairs: { gameId: string, text: string, textHash: string }[]) {
  if (!pairs.length) return 0
  const s = await settingsRepo.get()
  const model = s.embeddingModel
  const batchSize = 32
  let done = 0
  for (let i = 0; i < pairs.length; i += batchSize) {
    const batch = pairs.slice(i, i + batchSize)
    try {
      const vectors = await embedTexts(batch.map(b => b.text))
      const now = Date.now()
      const rows: EmbeddingRow[] = batch.map((b, idx) => ({
        gameId: b.gameId,
        vector: vectors[idx],
        model,
        updatedAt: now,
        textHash: b.textHash
      }))
      await embeddingsRepo.upsertMany(rows)
      done += batch.length
    } catch (e) {
      console.error('Embedding batch failed:', e)
      // continue with next batches
    }
  }
  return done
}