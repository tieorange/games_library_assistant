import { Game } from './types'
import { normalizeText, truncate } from '../infrastructure/vector/text'

export function buildGameText(g: Game): string {
  const parts: string[] = []
  parts.push(g.title)
  parts.push(g.platform)
  if (g.tags?.length) parts.push('tags: ' + g.tags.join(', '))
  if (g.details?.shortDescription) parts.push(g.details.shortDescription)
  if (g.details?.features?.length) parts.push('features: ' + g.details.features.join(', '))
  if (g.details?.genres?.length) parts.push('genres: ' + g.details.genres.join(', '))
  if (g.details?.players) {
    const p = g.details.players
    parts.push(`players: ${p.min ?? '?'}-${p.max ?? '?'} ${p.mode ?? ''}`.trim())
  }
  return truncate(normalizeText(parts.filter(Boolean).join(' | ')), 4000)
}