import type { Game, GameDetails } from '../../domain/types'
import GamesRepository from '../../infrastructure/repositories/gamesRepo'
import GamebrainClient, { type GamebrainGame, hasGamebrainKey } from '../../infrastructure/gamebrain/GamebrainClient'
import { normalizeText } from '../../infrastructure/vector/text'

const CACHE_STORAGE_KEY = 'gba:gamebrain:cache'
const CACHE_MAX_ENTRIES = 400
const CACHE_RETRY_AFTER_MS = 1000 * 60 * 60 * 24 // 24 hours

export type CacheEntry = {
  fetchedAt: number
  status: 'ok' | 'miss'
  data?: CachedGamebrainPayload
}

export type CachedGamebrainPayload = {
  name: string
  shortDescription?: string
  genres?: string[]
  tags?: string[]
  playModes?: string[]
  link?: string
  image?: string
  platforms?: string[]
}

const requestedIds = new Set<string>()

export default class GameDetailsService {
  constructor(
    private readonly gamesRepo: GamesRepository,
    private readonly client: GamebrainClient
  ) {}

  async enrichGames(
    games: Game[],
    opts: { force?: boolean; signal?: AbortSignal } = {}
  ): Promise<number> {
    if (!games.length) return 0
    // Gate outbound calls if no key configured
    if (!hasGamebrainKey()) return 0

    const updates: Game[] = []
    let cache = this.loadCache()

    for (const game of games) {
      if (opts.signal?.aborted) break
      if (!opts.force && !this.needsEnrichment(game)) continue

      const cacheEntry = cache[game.id]
      if (!opts.force && cacheEntry) {
        if (cacheEntry.status === 'miss' && !this.cacheExpired(cacheEntry.fetchedAt)) {
          continue
        }
        if (cacheEntry.status === 'ok' && cacheEntry.data && !this.cacheExpired(cacheEntry.fetchedAt)) {
          const merged = this.mergeGame(game, cacheEntry.data)
          if (merged) updates.push(merged)
          continue
        }
      }

      // Dedupe within session (in-flight or completed)
      if (requestedIds.has(game.id)) {
        continue
      }
      requestedIds.add(game.id)

      const res = await this.client.searchGames(game.title, { limit: 5, signal: opts.signal })
      if (!res.ok) {
        cache[game.id] = { fetchedAt: Date.now(), status: 'miss' }
        cache = this.maybePersistCache(cache)
        continue
      }

      const candidate = this.pickBestMatch(game, res.value)
      if (!candidate) {
        cache[game.id] = { fetchedAt: Date.now(), status: 'miss' }
        cache = this.maybePersistCache(cache)
        continue
      }

      const payload = this.toCachedPayload(candidate)
      cache[game.id] = { fetchedAt: Date.now(), status: 'ok', data: payload }
      cache = this.maybePersistCache(cache)
      const merged = this.mergeGame(game, payload)
      if (merged) {
        updates.push(merged)
      }
      await this.delay(120) // polite spacing between requests
    }

    if (!updates.length) return 0
    await this.gamesRepo.upsertMany(updates)
    return updates.length
  }

  needsEnrichment(game: Game): boolean {
    if (!game.details) return true
    if (!game.details.shortDescription) return true
    if (!game.details.genres || game.details.genres.length === 0) return true
    return false
  }

  private pickBestMatch(game: Game, candidates: GamebrainGame[]): GamebrainGame | null {
    if (!candidates.length) return null
    const normTitle = this.normalizeTitle(game.title)
    let best: { score: number; candidate: GamebrainGame } | null = null
    for (const c of candidates) {
      if (!c.name) continue
      const score = this.similarity(normTitle, this.normalizeTitle(c.name)) + this.platformBonus(game.platform, c)
      if (!best || score > best.score) {
        best = { score, candidate: c }
      }
    }
    return best ? best.candidate : null
  }

  private platformBonus(platform: Game['platform'], candidate: GamebrainGame): number {
    if (!candidate.platforms?.length) return 0
    const search = platform === 'PS5' ? ['playstation_5', 'playstation', 'ps5', 'sony'] : ['playstation_4', 'playstation', 'ps4', 'sony']
    const has = candidate.platforms.some(p => p?.value && search.includes(p.value.toLowerCase()))
    return has ? 0.3 : 0
  }

  private similarity(a: string, b: string): number {
    if (!a || !b) return 0
    if (a === b) return 1
    const shorter = a.length < b.length ? a : b
    const longer = a.length < b.length ? b : a
    const match = longer.indexOf(shorter)
    if (match !== -1) return shorter.length / longer.length
    let hits = 0
    const len = Math.max(a.length, b.length)
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      if (a[i] === b[i]) hits++
    }
    return hits / len
  }

  private normalizeTitle(title: string): string {
    return title.toLowerCase().replace(/[^a-z0-9]/g, '')
  }

  private mergeGame(game: Game, payload: CachedGamebrainPayload): Game | null {
    let changed = false
    const nextDetails: GameDetails = { ...(game.details ?? {}) }

    if (!nextDetails.shortDescription && payload.shortDescription) {
      nextDetails.shortDescription = payload.shortDescription
      changed = true
    }

    if (payload.genres?.length) {
      const existing = new Set(nextDetails.genres ?? [])
      const additions = payload.genres.filter(Boolean)
      let added = false
      for (const g of additions) {
        if (!existing.has(g)) {
          existing.add(g)
          added = true
        }
      }
      if (added) {
        nextDetails.genres = Array.from(existing)
        changed = true
      }
    }

    const features: string[] = []
    if (payload.tags?.length) features.push(...payload.tags)
    if (payload.playModes?.length) features.push(...payload.playModes)
    if (features.length) {
      const existing = new Set(nextDetails.features ?? [])
      let added = false
      for (const f of features) {
        if (f && !existing.has(f)) {
          existing.add(f)
          added = true
        }
      }
      if (added) {
        nextDetails.features = Array.from(existing)
        changed = true
      }
    }

    const prevTags = game.tags ?? []
    const nextTags = [...prevTags]
    if (payload.tags?.length) {
      for (const tag of payload.tags) {
        if (!tag) continue
        const normalized = normalizeText(tag)
        const exists = nextTags.some(t => t.toLowerCase() === normalized.toLowerCase())
        if (!exists) {
          nextTags.push(normalized)
          changed = true
        }
      }
    }

    const next: Game = {
      ...game,
      tags: nextTags,
      details: this.sanitizeDetails(nextDetails),
    }

    if (!game.imageUrl && payload.image) {
      next.imageUrl = payload.image
      changed = true
    }

    if (!game.storeUrl && payload.link) {
      next.storeUrl = payload.link
      changed = true
    }

    return changed ? next : null
  }

  private toCachedPayload(candidate: GamebrainGame): CachedGamebrainPayload {
    const genres = candidate.genres?.map(g => g?.name).filter(Boolean) as string[]
    const tags = candidate.tags?.map(t => t?.name).filter(Boolean) as string[]
    const playModes = candidate.play_modes?.map(m => m?.name || m?.value).filter(Boolean) as string[]
    const platforms = candidate.platforms?.map(p => p?.value || p?.name).filter(Boolean) as string[]
    const link = this.pickStoreUrl(candidate)
    return {
      name: candidate.name,
      shortDescription: candidate.short_description || undefined,
      genres: genres?.map(normalizeText),
      tags: tags?.map(normalizeText),
      playModes: playModes?.map(normalizeText),
      image: candidate.image,
      link: link,
      platforms,
    }
  }

  private pickStoreUrl(candidate: GamebrainGame): string | undefined {
    const offerUrl = candidate.offers?.find(o => o?.url)?.url
    if (offerUrl) return offerUrl
    const official = candidate.official_stores?.find(s => s?.url)?.url
    if (official) return official
    return candidate.link
  }

  private sanitizeDetails(details: GameDetails): GameDetails | undefined {
    const cleaned: GameDetails = {}
    if (details.shortDescription) cleaned.shortDescription = details.shortDescription
    if (details.features?.length) cleaned.features = details.features.filter(Boolean)
    if (details.players) cleaned.players = details.players
    if (details.genres?.length) cleaned.genres = details.genres.filter(Boolean)
    return Object.keys(cleaned).length ? cleaned : undefined
  }

  private loadCache(): Record<string, CacheEntry> {
    if (typeof window === 'undefined' || !window.localStorage) return {}
    try {
      const raw = window.localStorage.getItem(CACHE_STORAGE_KEY)
      if (!raw) return {}
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') return parsed as Record<string, CacheEntry>
      return {}
    } catch {
      return {}
    }
  }

  private cacheExpired(fetchedAt: number): boolean {
    return Date.now() - fetchedAt > CACHE_RETRY_AFTER_MS
  }

  private maybePersistCache(cache: Record<string, CacheEntry>): Record<string, CacheEntry> {
    const keys = Object.keys(cache)
    if (keys.length > CACHE_MAX_ENTRIES) {
      keys
        .sort((a, b) => cache[a].fetchedAt - cache[b].fetchedAt)
        .slice(0, keys.length - CACHE_MAX_ENTRIES)
        .forEach(key => delete cache[key])
    }
    this.saveCache(cache)
    return cache
  }

  private saveCache(cache: Record<string, CacheEntry>) {
    if (typeof window === 'undefined' || !window.localStorage) return
    try {
      window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(cache))
    } catch {
      // ignore quota errors
    }
  }

  private delay(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms))
  }
}
