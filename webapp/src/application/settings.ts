import { settingsRepo } from '../infrastructure/repositories/settingsRepo'
import type { Settings } from '../domain/types'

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