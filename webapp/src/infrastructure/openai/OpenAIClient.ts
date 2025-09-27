import { strictJsonMatchesSchema } from '../../domain/validation'
import { OPENAI_MAX_RETRIES, OPENAI_RETRY_BASE_MS, OPENAI_TIMEOUT_MS } from '../config/constants'
import { logger } from '../logging/logger'
import type { Result } from '../../domain/types'

const EMB_URL = 'https://api.openai.com/v1/embeddings'
const CHAT_URL = 'https://api.openai.com/v1/chat/completions'
const DEBUG = false as const

export type OpenAIErrorCode =
  | 'TIMEOUT'
  | 'NETWORK'
  | 'RATE_LIMIT'
  | 'SERVER'
  | 'UNAUTHORIZED'
  | 'INVALID_KEY'
  | 'BAD_REQUEST'

export function normalizeApiKey(input: string): string {
  const trimmed = (input || '').trim().replace(/\s+/g, ' ')
  const match = trimmed.match(/sk-[A-Za-z0-9\-_]{20,}/)
  if (match) return match[0]
  return trimmed
}

export function isValidApiKey(key: string): boolean {
  if (!key) return false
  return /^sk-[A-Za-z0-9\-_]{20,}$/.test(key)
}

type Models = { embeddingModel: string; reasoningModel: string }

type FetchRetryOpts = {
  method: 'POST'
  url: string
  headers: Record<string, string>
  body: any
  signal?: AbortSignal
  timeoutMs?: number
  maxRetries?: number
  retryBaseMs?: number
}

export default class OpenAIClient {
  constructor(
    private readonly getKey: () => string | undefined,
    private readonly getModels: () => Models
  ) {}

  private async fetchWithRetry(opts: FetchRetryOpts): Promise<Result<Response>> {
    const {
      url, method, headers, body, signal,
      timeoutMs = OPENAI_TIMEOUT_MS,
      maxRetries = OPENAI_MAX_RETRIES,
      retryBaseMs = OPENAI_RETRY_BASE_MS,
    } = opts

    let attempt = 0
    while (true) {
      attempt++
      const ac = new AbortController()
      const timers: number[] = []
      const onAbort = () => ac.abort()
      try {
        if (signal) {
          if (signal.aborted) {
            return { ok: false, code: 'NETWORK', message: 'Aborted' }
          }
          signal.addEventListener('abort', onAbort, { once: true })
        }
        const t = setTimeout(() => ac.abort(), timeoutMs) as unknown as number
        timers.push(t)

        const res = await fetch(url, {
          method,
          headers,
          body: JSON.stringify(body),
          signal: ac.signal,
        })

        if (res.status === 401) {
          return { ok: false, code: 'UNAUTHORIZED', message: 'Unauthorized (invalid key or not permitted)' }
        }

        if (res.status === 429 || (res.status >= 500 && res.status <= 599)) {
          if (attempt <= maxRetries + 1) {
            const backoff = Math.round(retryBaseMs * Math.pow(2, attempt - 1) + Math.random() * 100)
            if (DEBUG) logger.warn('Retrying OpenAI request', { attempt, status: res.status, backoff })
            await new Promise(r => setTimeout(r, backoff))
            continue
          }
          return {
            ok: false,
            code: res.status === 429 ? 'RATE_LIMIT' : 'SERVER',
            message: `OpenAI error ${res.status}`,
          }
        }

        if (!res.ok) {
          const txt = await res.text().catch(() => '')
          return { ok: false, code: 'BAD_REQUEST', message: `OpenAI request failed: ${txt || res.status}` }
        }

        return { ok: true, value: res }
      } catch (e: any) {
        if (e?.name === 'AbortError') {
          const code: OpenAIErrorCode = signal?.aborted ? 'NETWORK' : 'TIMEOUT'
          return { ok: false, code, message: code === 'TIMEOUT' ? 'Request timed out' : 'Request aborted' }
        }
        if (attempt <= maxRetries + 1) {
          const backoff = Math.round(retryBaseMs * Math.pow(2, attempt - 1) + Math.random() * 100)
          if (DEBUG) logger.warn('Retrying OpenAI request after network error', { attempt, error: String(e), backoff })
          await new Promise(r => setTimeout(r, backoff))
          continue
        }
        return { ok: false, code: 'NETWORK', message: 'Network error contacting OpenAI' }
      } finally {
        if (signal) signal.removeEventListener('abort', onAbort)
        for (const id of timers) clearTimeout(id as any)
      }
    }
  }

  async embedTexts(inputs: string[], signal?: AbortSignal): Promise<Result<{ vectors: number[][] }>> {
    if (!inputs.length) return { ok: true, value: { vectors: [] } }

    const key = normalizeApiKey(this.getKey() || '')
    if (!key) {
      return { ok: false, code: 'UNAUTHORIZED', message: 'OpenAI API key missing. Set it in Settings.' }
    }
    if (!isValidApiKey(key)) {
      return { ok: false, code: 'INVALID_KEY', message: 'Invalid OpenAI API key' }
    }

    const { embeddingModel } = this.getModels()

    const res = await this.fetchWithRetry({
      url: EMB_URL,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${key}`,
        'Content-Type': 'application/json'
      },
      body: {
        model: embeddingModel,
        input: inputs
      },
      signal,
    })

    if (!res.ok) return res

    try {
      const data = await res.value.json()
      const vectors = data.data.map((d: any) => d.embedding as number[])
      return { ok: true, value: { vectors } }
    } catch {
      return { ok: false, code: 'SERVER', message: 'Malformed embeddings response' }
    }
  }

  async chatStrictJSON(system: string, user: string, signal?: AbortSignal): Promise<Result<{ matches: { id: string, score: number, reason: string }[] }>> {
    const key = normalizeApiKey(this.getKey() || '')
    if (!key) {
      return { ok: false, code: 'UNAUTHORIZED', message: 'OpenAI API key missing. Set it in Settings.' }
    }
    if (!isValidApiKey(key)) {
      return { ok: false, code: 'INVALID_KEY', message: 'Invalid OpenAI API key' }
    }

    const { reasoningModel } = this.getModels()

    const res = await this.fetchWithRetry({
      url: CHAT_URL,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${key}`,
        'Content-Type': 'application/json'
      },
      body: {
        model: reasoningModel,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ],
        response_format: { type: 'json_object' },
        temperature: 0
      },
      signal,
    })

    if (!res.ok) return res

    try {
      const data = await res.value.json()
      const content = data.choices?.[0]?.message?.content
      if (!content) {
        return { ok: false, code: 'SERVER', message: 'Empty response from model' }
      }

      let obj: any
      try {
        obj = JSON.parse(content)
      } catch {
        let cleaned = content.trim()
        if (cleaned.startsWith('```')) {
          cleaned = cleaned.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim()
        }
        const objStart = cleaned.indexOf('{')
        const objEnd = cleaned.lastIndexOf('}')
        const arrStart = cleaned.indexOf('[')
        const arrEnd = cleaned.lastIndexOf(']')
        const candidate =
          (objStart !== -1 && objEnd !== -1 && objEnd > objStart)
            ? cleaned.slice(objStart, objEnd + 1)
            : (arrStart !== -1 && arrEnd !== -1 && arrEnd > arrStart)
              ? cleaned.slice(arrStart, arrEnd + 1)
              : ''
        try {
          obj = JSON.parse(candidate)
        } catch {
          if (DEBUG) logger.warn('Raw model content (invalid JSON):', content)
          return { ok: false, code: 'SERVER', message: 'Model returned malformed JSON' }
        }
      }

      const direct = strictJsonMatchesSchema.safeParse(obj)
      if (direct.success) return { ok: true, value: direct.data }

      const altList =
        (Array.isArray(obj?.matches) ? obj.matches :
        Array.isArray(obj?.top_games) ? obj.top_games :
        Array.isArray(obj?.results) ? obj.results :
        Array.isArray(obj?.recommendations) ? obj.recommendations :
        Array.isArray(obj?.games) ? obj.games :
        Array.isArray(obj?.items) ? obj.items :
        null) as any[] | null

      if (altList) {
        const mapped = altList.map((it: any) => ({
          id: it?.id ?? it?.gameId ?? it?.game?.id ?? '',
          score: typeof it?.score === 'number'
            ? it.score
            : (typeof it?.similarity === 'number' ? it.similarity : 0),
          reason: typeof it?.reason === 'string'
            ? it.reason
            : (typeof it?.facts === 'string'
              ? it.facts
              : (typeof it?.title === 'string' ? it.title : ''))
        })).filter((m: any) => typeof m.id === 'string' && m.id.length > 0)

        const coerced = { matches: mapped }
        const coercedParsed = strictJsonMatchesSchema.safeParse(coerced)
        if (coercedParsed.success) {
          if (DEBUG) logger.debug('Coerced model JSON to expected schema')
          return { ok: true, value: coercedParsed.data }
        }
      }

      if (DEBUG) logger.warn('Model JSON failed schema validation:', obj)
      return { ok: false, code: 'SERVER', message: 'Model returned malformed JSON' }
    } catch {
      return { ok: false, code: 'SERVER', message: 'Malformed chat response' }
    }
  }
}