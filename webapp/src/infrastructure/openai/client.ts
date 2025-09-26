import { settingsRepo } from '../repositories/settingsRepo'
import { strictJsonMatchesSchema } from '../../domain/validation'

const EMB_URL = 'https://api.openai.com/v1/embeddings'
const CHAT_URL = 'https://api.openai.com/v1/chat/completions'
const DEBUG = false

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

async function requireKey() {
  const s = await settingsRepo.get()
  if (!s.apiKey) throw new Error('OpenAI API key missing. Set it in Settings.')
  return s
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (!texts.length) return []
  const s = await requireKey()
  const key = normalizeApiKey(s.apiKey || '')
  if (!isValidApiKey(key)) {
    const err = new Error('Invalid OpenAI API key')
    ;(err as any).name = 'OpenAIKeyInvalid'
    throw err
  }
  const res = await fetch(EMB_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: s.embeddingModel,
      input: texts
    })
  })
  if (res.status === 401) {
    const _ = await res.text().catch(() => '')
    const err = new Error('Invalid OpenAI API key')
    ;(err as any).name = 'OpenAIKeyUnauthorized'
    throw err
  }
  if (!res.ok) {
    const msg = await res.text()
    throw new Error('Embedding request failed: ' + msg)
  }
  const data = await res.json()
  return data.data.map((d: any) => d.embedding as number[])
}

type MatchJSON = { matches: { id: string, score: number, reason: string }[] }

export async function chatStrictJSON(system: string, user: string): Promise<MatchJSON> {
  const s = await requireKey()
  const key = normalizeApiKey(s.apiKey || '')
  if (!isValidApiKey(key)) {
    const err = new Error('Invalid OpenAI API key')
    ;(err as any).name = 'OpenAIKeyInvalid'
    throw err
  }
  const res = await fetch(CHAT_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: s.reasoningModel,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user }
      ],
      response_format: { type: 'json_object' },
      temperature: 0
    })
  })
  if (res.status === 401) {
    const _ = await res.text().catch(() => '')
    const err = new Error('Invalid OpenAI API key')
    ;(err as any).name = 'OpenAIKeyUnauthorized'
    throw err
  }
  if (!res.ok) {
    const msg = await res.text()
    throw new Error('Chat request failed: ' + msg)
  }
  const data = await res.json()
  const content = data.choices?.[0]?.message?.content
  if (!content) throw new Error('Empty response from model')

  // Try to parse JSON with fallbacks for common wrapper formats
  let obj: any
  try {
    obj = JSON.parse(content)
  } catch {
    // Attempt to strip markdown code fences and extract JSON object/array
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
      if (DEBUG) console.warn('Raw model content (invalid JSON):', content)
      throw new Error('Model returned malformed JSON')
    }
  }

  // Validate against strict schema
  const direct = strictJsonMatchesSchema.safeParse(obj)
  if (direct.success) return direct.data

  // Coerce common alternative shapes into expected schema (robustness)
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
      if (DEBUG) console.debug('Coerced model JSON to expected schema')
      return coercedParsed.data
    }
  }

  if (DEBUG) console.warn('Model JSON failed schema validation:', obj)
  throw new Error('Model returned malformed JSON')
}