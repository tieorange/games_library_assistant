import type { Result, Game } from '../../domain/types'
import { parseImportPayload } from '../../domain/validation'
import type GamesRepository from '../../infrastructure/repositories/gamesRepo'
import type EmbeddingsRepository from '../../infrastructure/repositories/embeddingsRepo'
import { normalizeText } from '../../infrastructure/vector/text'

/**
 * ImportService: validates and upserts games; returns new vs updated counts.
 * No UI state. No embedding computation here.
 */
export default class ImportService {
  constructor(
    private readonly gamesRepo: GamesRepository,
    private readonly embeddingsRepo: EmbeddingsRepository
  ) {}

  async importPayload(input: unknown): Promise<Result<{ newGames: number; updated: number }>> {
    try {
      // 1) Validate and normalize payload
      const parsed = parseImportPayload(input)
      const dedupMap = new Map<string, Game>()
      for (const g of parsed) {
        // Keep last occurrence per id; normalize some string fields
        dedupMap.set(g.id, {
          ...g,
          title: normalizeText(g.title),
          mediaType: normalizeText(g.mediaType),
          librarySource: normalizeText(g.librarySource),
          tags: Array.isArray(g.tags) ? g.tags.map((t: string) => normalizeText(t)) : [],
        })
      }
      const games = Array.from(dedupMap.values())

      // 2) Compute new vs updated counts by comparing existing ids
      const existingIds = new Set(await this.gamesRepo.listAllIds())
      let newGames = 0
      let updated = 0
      for (const g of games) {
        if (existingIds.has(g.id)) updated++
        else newGames++
      }

      // 3) Upsert
      await this.gamesRepo.upsertMany(games)

      return { ok: true, value: { newGames, updated } }
    } catch (e: any) {
      return { ok: false, code: 'IMPORT_ERROR', message: e?.message || 'Import failed' }
    }
  }
}