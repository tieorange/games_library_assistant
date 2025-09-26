import { settingsRepo } from '../repositories/settingsRepo'
import { strictJsonMatchesSchema } from '../../domain/validation'

const EMB_URL = 'https://api.openai.com/v1/embeddings'
const CHAT_URL = 'https://api.openai.com/v1/chat/completions'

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
  try {
    const parsed = JSON.parse(content)
    const result = strictJsonMatchesSchema.parse(parsed)
    return result
  } catch (e) {
    console.error('Raw model content (invalid JSON?):', content)
    throw new Error('Model returned malformed JSON')
  }
}