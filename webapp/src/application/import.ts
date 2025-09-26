import { parseImportPayload } from '../domain/validation'
import { gamesRepo } from '../infrastructure/repositories/gamesRepo'
import { embeddingsRepo } from '../infrastructure/repositories/embeddingsRepo'
import { buildGameText } from '../domain/text'
import { computeEmbeddingsForTexts } from './embeddingIndex'

function hashText(s: string): string {
  // Simple DJB2 hash to hex
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) + s.charCodeAt(i)
  return (h >>> 0).toString(16)
}

export async function importPayload(raw: unknown) {
  const games = parseImportPayload(raw)
  await gamesRepo.upsertMany(games)

  // Determine which embeddings need update
  const toEmbed: { gameId: string, text: string, textHash: string }[] = []
  for (const g of games) {
    const text = buildGameText(g)
    const textHash = hashText(text)
    const existing = await embeddingsRepo.getById(g.id)
    if (!existing || existing.textHash !== textHash) {
      toEmbed.push({ gameId: g.id, text, textHash })
    }
  }

  let embedded = 0
  if (toEmbed.length) {
    embedded = await computeEmbeddingsForTexts(toEmbed)
  }
  return { upserted: games.length, embedded }
}