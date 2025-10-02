import type { Result } from '../../domain/types'
import { logger } from '../logging/logger'

const DEFAULT_BASE_URL = 'https://api.gamebrain.co/v1/games'
const DEFAULT_TIMEOUT_MS = 10_000
// Read key from Vite env; if absent, gating will short-circuit requests
const ENV_GAMEBRAIN_KEY = (import.meta as any)?.env?.VITE_GAMEBRAIN_KEY as string | undefined

export type GamebrainPlatform = {
  value?: string
  name?: string
}

export type GamebrainTag = {
  value?: string
  name?: string
}

export type GamebrainOffer = {
  price?: {
    currency?: string
    value?: number
    discount_percent?: number
  }
  store_name?: string
  platform?: string
  title?: string
  url?: string
}

export type GamebrainGame = {
  id: number
  name: string
  link?: string
  image?: string
  short_description?: string
  genre?: string | null
  genres?: GamebrainTag[]
  tags?: GamebrainTag[]
  play_modes?: GamebrainTag[]
  platforms?: GamebrainPlatform[]
  offers?: GamebrainOffer[]
  official_stores?: { url?: string; source?: string }[]
}

export type GamebrainSearchResponse = {
  results: GamebrainGame[]
}

export function hasGamebrainKey(): boolean {
  return typeof ENV_GAMEBRAIN_KEY === 'string' && ENV_GAMEBRAIN_KEY.trim().length > 0
}

let warnedNoKey = false

export default class GamebrainClient {
  constructor(
    private readonly baseUrl: string = DEFAULT_BASE_URL,
    private readonly timeoutMs: number = DEFAULT_TIMEOUT_MS,
    private readonly apiKey: string = ENV_GAMEBRAIN_KEY || ''
  ) {}

  async searchGames(
    query: string,
    opts: { limit?: number; signal?: AbortSignal } = {}
  ): Promise<Result<GamebrainGame[]>> {
    if (!query.trim()) {
      return { ok: false, code: 'EMPTY_QUERY', message: 'Query is empty' }
    }

    if (typeof fetch !== 'function') {
      return { ok: false, code: 'UNSUPPORTED', message: 'Fetch API unavailable' }
    }

    // Gate: avoid network spam if no key is configured
    if (!hasGamebrainKey()) {
      if (!warnedNoKey) {
        warnedNoKey = true
        logger.warn('Gamebrain key not configured; skipping enrichment requests.')
      }
      return { ok: true, value: [] }
    }

    const limit = Math.min(Math.max(opts.limit ?? 5, 1), 10)
    const params = new URLSearchParams({ query, limit: String(limit) })
    const url = `${this.baseUrl}?${params.toString()}`
    const controller = new AbortController()
    const signal = controller.signal
    const cleanup = this._attachSignals(controller, opts.signal)
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs)

    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
          'x-api-key': this.apiKey,
        },
        signal,
      })

      if (!res.ok) {
        const code = this._mapStatusToCode(res.status)
        const message = this._statusMessage(res.status)
        return { ok: false, code, message }
      }

      const data = (await res.json()) as GamebrainSearchResponse
      if (!data || !Array.isArray(data.results)) {
        return { ok: false, code: 'BAD_RESPONSE', message: 'Invalid response from Gamebrain API' }
      }

      return { ok: true, value: data.results }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { ok: false, code: 'TIMEOUT', message: 'Gamebrain request timed out' }
      }
      return { ok: false, code: 'NETWORK', message: err?.message || 'Network error contacting Gamebrain API' }
    } finally {
      clearTimeout(timeout)
      cleanup()
    }
  }

  private _attachSignals(controller: AbortController, external?: AbortSignal) {
    if (!external) return () => {}
    const onAbort = () => controller.abort()
    external.addEventListener('abort', onAbort, { once: true })
    return () => external.removeEventListener('abort', onAbort)
  }

  private _mapStatusToCode(status: number): string {
    if (status === 401 || status === 403) return 'UNAUTHORIZED'
    if (status === 429) return 'RATE_LIMIT'
    if (status >= 500) return 'SERVER'
    return 'HTTP_ERROR'
  }

  private _statusMessage(status: number): string {
    switch (status) {
      case 401:
      case 403:
        return 'Unauthorized Gamebrain API request'
      case 404:
        return 'Game not found'
      case 429:
        return 'Gamebrain API rate limit exceeded'
      default:
        if (status >= 500) return 'Gamebrain API server error'
        return 'Unexpected Gamebrain API error'
    }
  }
}
