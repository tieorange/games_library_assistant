import { settingsRepo } from '../infrastructure/repositories/settingsRepo'
import type { Settings } from '../domain/types'
import { embedTexts } from '../infrastructure/openai/client'

export async function getSettings(): Promise<Settings> {
  return settingsRepo.get()
}

export async function saveSettings(partial: Partial<Settings>) {
  return settingsRepo.set(partial)
}

export async function ensureApiKey() {
  const s = await settingsRepo.get()
  if (!s.apiKey) throw new Error('OpenAI API key missing')
  return s.apiKey
}

export async function testOpenAIKey(): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const s = await settingsRepo.get()
    if (!s.apiKey) {
      return { ok: false, message: 'No API key set' }
    }
    // Minimal embeddings request to validate the key without persisting anything
    await embedTexts(['ping'])
    return { ok: true }
  } catch (e: any) {
    const name = e?.name || ''
    if (name === 'OpenAIKeyInvalid' || name === 'OpenAIKeyUnauthorized') {
      return { ok: false, message: 'Invalid OpenAI API key' }
    }
    return { ok: false, message: e?.message || 'Key test failed' }
  }
}