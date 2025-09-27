import { parseImportPayload } from '../domain/validation'
import { gamesRepo } from '../infrastructure/repositories/gamesRepo'
import { embeddingsRepo } from '../infrastructure/repositories/embeddingsRepo'
import { buildGameText } from '../domain/text'
import { computeEmbeddingsForTexts } from './embeddingIndex'
import { sha256Hex } from '../infrastructure/vector/text'
import { settingsRepo } from '../infrastructure/repositories/settingsRepo'
import type { Result } from '../domain/types'

export async function importPayload(raw: unknown): Promise<Result<{ upserted: number; embedded: number; totalPending: number; missingKey: boolean }>> {
  try {
    const games = parseImportPayload(raw)
    await gamesRepo.upsertMany(games)

    // Precompute text + hashes
    const s = await settingsRepo.get()
    const model = s.embeddingModel

    const textHashMap = new Map<string, string>()
    const pairs: { gameId: string, text: string, textHash: string }[] = []
    for (const g of games) {
      const text = buildGameText(g)
      const textHash = await sha256Hex(text)
      textHashMap.set(g.id, textHash)
      pairs.push({ gameId: g.id, text, textHash })
    }

    // Determine which need embeddings or are stale
    const missingIds = await embeddingsRepo.findMissingOrStale(textHashMap, model)
    const toEmbed = pairs.filter(p => missingIds.includes(p.gameId))

    let embedded = 0
    let totalPending = toEmbed.length
    let missingKey = false

    if (toEmbed.length) {
      const res = await computeEmbeddingsForTexts(toEmbed)
      embedded = res.embedded
      totalPending = res.total
      missingKey = !!res.missingKey
    }

    return { ok: true, value: { upserted: games.length, embedded, totalPending, missingKey } }
  } catch (e: any) {
    return { ok: false, code: 'IMPORT_ERROR', message: e?.message || 'Import failed' }
  }
}