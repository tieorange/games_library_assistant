import { embeddingsRepo } from '../infrastructure/repositories/embeddingsRepo'
import { settingsRepo } from '../infrastructure/repositories/settingsRepo'
import { embedTexts } from '../infrastructure/openai/client'
import type { EmbeddingRow } from '../infrastructure/db/schema'
import { gamesRepo } from '../infrastructure/repositories/gamesRepo'
import { buildGameText } from '../domain/text'
import { sha256Hex } from '../infrastructure/vector/text'
import { EMBED_BATCH_SIZE, IDLE_YIELD_MS } from '../infrastructure/config/constants'
import { logger } from '../infrastructure/logging/logger'

export type BuildEmbeddingsResult = {
  embedded: number
  total: number
  missingKey?: boolean
  invalidKey?: boolean
  canceled?: boolean
}

async function idleYield(ms = IDLE_YIELD_MS) {
  if (ms <= 0) return
  await new Promise(r => setTimeout(r, ms))
}

// Incremental embedding builder for provided game/text pairs
export async function computeEmbeddingsForTexts(
  pairs: { gameId: string, text: string, textHash: string }[],
  onProgress?: (embedded: number, total: number) => void,
  opts?: { signal?: AbortSignal }
): Promise<BuildEmbeddingsResult> {
  const total = pairs.length
  if (!total) return { embedded: 0, total }

  const s = await settingsRepo.get()
  const model = s.embeddingModel
  if (!s.apiKey) {
    return { embedded: 0, total, missingKey: true, invalidKey: true }
  }

  const batchSize = EMBED_BATCH_SIZE
  let done = 0
  for (let i = 0; i < pairs.length; i += batchSize) {
    if (opts?.signal?.aborted) {
      return { embedded: done, total, canceled: true }
    }
    const batch = pairs.slice(i, i + batchSize)
    const texts = batch.map(b => b.text)

    const res = await embedTexts(texts, { signal: opts?.signal })
    if (!res.ok) {
      logger.warn('Embedding batch failed', { code: res.code, message: res.message })
      if (res.code === 'INVALID_KEY') {
        return { embedded: done, total, missingKey: true, invalidKey: true }
      }
      if (res.code === 'UNAUTHORIZED') {
        return { embedded: done, total, invalidKey: true }
      }
      // For other errors, continue to next batch
      continue
    }

    const vectors = res.value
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
    await idleYield()
  }
  return { embedded: done, total }
}

// Helper to ensure embeddings exist for all games in the library
export async function ensureEmbeddingsForAll(
  onProgress?: (embedded: number, total: number) => void,
  opts?: { signal?: AbortSignal }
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

  return computeEmbeddingsForTexts(toBuild, onProgress, { signal: opts?.signal })
}