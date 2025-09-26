import { embeddingsRepo } from '../infrastructure/repositories/embeddingsRepo'
import { settingsRepo } from '../infrastructure/repositories/settingsRepo'
import { embedTexts } from '../infrastructure/openai/client'
import type { EmbeddingRow } from '../infrastructure/db/schema'
import { gamesRepo } from '../infrastructure/repositories/gamesRepo'
import { buildGameText } from '../domain/text'
import { sha256Hex } from '../infrastructure/vector/text'

export type BuildEmbeddingsResult = {
  embedded: number
  total: number
  missingKey?: boolean
  invalidKey?: boolean
}

// Incremental embedding builder for provided game/text pairs
export async function computeEmbeddingsForTexts(
  pairs: { gameId: string, text: string, textHash: string }[],
  onProgress?: (embedded: number, total: number) => void
): Promise<BuildEmbeddingsResult> {
  const total = pairs.length
  if (!total) return { embedded: 0, total }

  const s = await settingsRepo.get()
  const model = s.embeddingModel
  if (!s.apiKey) {
    // Do not throw; let UI gate on this
    return { embedded: 0, total, missingKey: true, invalidKey: true }
  }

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
      onProgress?.(done, total)
    } catch (e: any) {
      console.error('Embedding batch failed:', e)
      if (e?.name === 'OpenAIKeyInvalid') {
        return { embedded: done, total, missingKey: true, invalidKey: true }
      }
      if (e?.name === 'OpenAIKeyUnauthorized') {
        return { embedded: done, total, invalidKey: true }
      }
      // continue on other errors
    }
  }
  return { embedded: done, total }
}

// Helper to ensure embeddings exist for all games in the library
export async function ensureEmbeddingsForAll(
  onProgress?: (embedded: number, total: number) => void
): Promise<BuildEmbeddingsResult> {
  const s = await settingsRepo.get()
  const model = s.embeddingModel
  const games = await gamesRepo.getAll()

  const textHashMap = new Map<string, string>()
  const pairs: { gameId: string, text: string, textHash: string }[] = []

  for (const g of games) {
    const text = buildGameText(g)
    const textHash = await sha256Hex(text)
    textHashMap.set(g.id, textHash)
    pairs.push({ gameId: g.id, text, textHash })
  }

  const missingIds = await embeddingsRepo.findMissingOrStale(textHashMap, model)
  const toBuild = pairs.filter(p => missingIds.includes(p.gameId))

  return computeEmbeddingsForTexts(toBuild, onProgress)
}