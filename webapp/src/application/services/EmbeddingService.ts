import type { Result } from '../../domain/types'
import type EmbeddingsRepository from '../../infrastructure/repositories/embeddingsRepo'
import type GamesRepository from '../../infrastructure/repositories/gamesRepo'
import OpenAIClient from '../../infrastructure/openai/OpenAIClient'
import { EMBED_BATCH_SIZE, IDLE_YIELD_MS } from '../../infrastructure/config/constants'
import { buildGameText } from '../../domain/text'
import { sha256Hex } from '../../infrastructure/vector/text'
import { logger } from '../../infrastructure/logging/logger'
import SettingsRepository, { settingsRepo as settingsRepoInstance } from '../../infrastructure/repositories/settingsRepo'

export default class EmbeddingService {
  constructor(
    private readonly embeddingsRepo: EmbeddingsRepository,
    private readonly gamesRepo: GamesRepository,
    private readonly openAI: OpenAIClient,
    // Optional explicit dependency; falls back to singleton for convenience
    private readonly settingsRepo: SettingsRepository = settingsRepoInstance as unknown as SettingsRepository,
  ) {}

  async ensureMissingOrStale(
    textHashes: Map<string, string>,
    signal?: AbortSignal
  ): Promise<Result<{ ids: string[] }>> {
    if (signal?.aborted) return { ok: false, code: 'CANCELED', message: 'Canceled' }
    try {
      const s = await this.settingsRepo.get()
      const ids = await this.embeddingsRepo.findMissingOrStale(textHashes, s.embeddingModel)
      return { ok: true, value: { ids } }
    } catch (e: any) {
      return { ok: false, code: 'ERROR', message: e?.message || 'Failed to compute missing/stale embeddings' }
    }
  }

  async computeForGameIds(
    ids: string[],
    signal?: AbortSignal,
    onProgress?: (completed: number, total: number) => void
  ): Promise<Result<{ completed: number; total: number; canceled?: boolean }>> {
    const total = ids.length
    if (total === 0) {
      onProgress?.(0, 0)
      return { ok: true, value: { completed: 0, total: 0 } }
    }

    try {
      const s = await this.settingsRepo.get()
      const model = s.embeddingModel
      let completed = 0

      for (let i = 0; i < ids.length; i += EMBED_BATCH_SIZE) {
        if (signal?.aborted) return { ok: true, value: { completed, total, canceled: true } }

        const batchIds = ids.slice(i, i + EMBED_BATCH_SIZE)
        const games = await Promise.all(batchIds.map(id => this.gamesRepo.getById(id)))
        const pairs = await Promise.all(games.map(async (g, idx) => {
          const id = batchIds[idx]
          if (!g) return null
          const text = buildGameText(g)
          const textHash = await sha256Hex(text)
          return { gameId: id, text, textHash }
        }))
        const validPairs = pairs.filter(Boolean) as { gameId: string, text: string, textHash: string }[]
        if (validPairs.length === 0) continue

        const embedRes = await this.openAI.embedTexts(validPairs.map(p => p.text), signal)
        if (!embedRes.ok) {
          logger.warn('Embedding batch failed', { code: embedRes.code, message: embedRes.message })
          if (embedRes.code === 'INVALID_KEY') {
            return { ok: false, code: 'INVALID_KEY', message: 'Invalid OpenAI API key' }
          }
          if (embedRes.code === 'UNAUTHORIZED') {
            return { ok: false, code: 'UNAUTHORIZED', message: 'OpenAI unauthorized' }
          }
          // For other transient errors, skip this batch but continue
          continue
        }

        const vectors = embedRes.value.vectors
        const now = Date.now()
        await this.embeddingsRepo.bulkUpsert(validPairs.map((p, idx) => ({
          gameId: p.gameId,
          vector: vectors[idx],
          model,
          updatedAt: now,
          textHash: p.textHash,
        })))

        completed += validPairs.length
        if (IDLE_YIELD_MS > 0) await new Promise(r => setTimeout(r, IDLE_YIELD_MS))
        else await Promise.resolve()
      }

      return { ok: true, value: { completed, total } }
    } catch (e: any) {
      return { ok: false, code: 'ERROR', message: e?.message || 'Failed to compute embeddings' }
    }
  }

  async ensureAllEmbeddings(
    signal?: AbortSignal,
    onProgress?: (completed: number, total: number) => void
  ): Promise<Result<{ completed: number; total: number; canceled?: boolean }>> {
    try {
      const s = await this.settingsRepo.get()
      const model = s.embeddingModel
      const allIds = await this.gamesRepo.listAllIds()

      // Build text hash map for all games
      const textHashes = new Map<string, string>()
      for (const id of allIds) {
        if (signal?.aborted) return { ok: true, value: { completed: 0, total: 0, canceled: true } }
        const g = await this.gamesRepo.getById(id)
        if (!g) continue
        const text = buildGameText(g)
        const hash = await sha256Hex(text)
        textHashes.set(id, hash)
      }

      const missing = await this.embeddingsRepo.findMissingOrStale(textHashes, model)
      if (missing.length === 0) {
        onProgress?.(0, 0)
        return { ok: true, value: { completed: 0, total: 0 } }
      }

      return this.computeForGameIds(missing, signal, onProgress)
    } catch (e: any) {
      return { ok: false, code: 'ERROR', message: e?.message || 'Failed to build embeddings' }
    }
  }
}