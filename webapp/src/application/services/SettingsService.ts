import type { Result, Settings } from '../../domain/types'
import SettingsRepository, { DEFAULT_SETTINGS } from '../../infrastructure/repositories/settingsRepo'
import OpenAIClient, { normalizeApiKey, isValidApiKey } from '../../infrastructure/openai/OpenAIClient'

export default class SettingsService {
  constructor(private readonly settingsRepo: SettingsRepository) {}

  async getSettings(): Promise<Settings> {
    return this.settingsRepo.get()
  }

  async saveApiKey(key: string | undefined): Promise<Result<Settings>> {
    const normalized = normalizeApiKey(key || '')
    if (normalized && !isValidApiKey(normalized)) {
      return { ok: false, code: 'INVALID_KEY', message: 'Invalid OpenAI API key' }
    }
    const updated = await this.settingsRepo.save({ apiKey: normalized || undefined })
    return { ok: true, value: updated }
  }

  async setModels(embeddingModel: string, reasoningModel: string): Promise<Result<Settings>> {
    const updated = await this.settingsRepo.save({ embeddingModel, reasoningModel })
    return { ok: true, value: updated }
  }

  async clearKey(): Promise<Result<Settings>> {
    const updated = await this.settingsRepo.clearKey()
    return { ok: true, value: updated }
  }

  /**
   * Performs a lightweight call to validate the current API key.
   * Uses embeddings endpoint to minimize token usage.
   */
  async testKey(openAIClient: OpenAIClient): Promise<Result<{ ok: true }>> {
    const s = await this.settingsRepo.get()
    const key = normalizeApiKey(s.apiKey || '')
    if (!key) return { ok: false, code: 'UNAUTHORIZED', message: 'OpenAI API key missing. Set it in Settings.' }
    if (!isValidApiKey(key)) return { ok: false, code: 'INVALID_KEY', message: 'Invalid OpenAI API key' }

    const res = await openAIClient.embedTexts(['hello'], undefined)
    if (!res.ok) {
      // Pass through normalized error
      return { ok: false, code: res.code, message: res.message }
    }
    return { ok: true, value: { ok: true } }
  }
}

// Convenience factory for ad-hoc usage (optional)
export function createDefaultSettings(): Settings {
  return { ...DEFAULT_SETTINGS }
}