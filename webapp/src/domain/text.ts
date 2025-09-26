import { Game } from './types'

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
  return parts.filter(Boolean).join(' | ').slice(0, 4000)
}