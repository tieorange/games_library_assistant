import { db, withTx } from '../db/db'
import type { Settings } from '../../domain/types'

export const DEFAULT_SETTINGS: Settings = {
  id: 'default',
  embeddingModel: 'text-embedding-3-small',
  reasoningModel: 'gpt-4o-mini',
  apiKey: undefined,
}

export default class SettingsRepository {
  constructor(private readonly _db = db) {}

  async get(): Promise<Settings> {
    const persisted = await db.settings.get('default')
    const merged: Settings = {
      ...DEFAULT_SETTINGS,
      ...persisted,
    }
    return merged
  }

  async save(partial: Partial<Settings>): Promise<Settings> {
    const curr = await this.get()
    const updated: Settings = {
      ...curr,
      ...partial,
    }
    await withTx('rw', async () => {
      await db.settings.put(updated)
    })
    return updated
  }

  async clearKey(): Promise<Settings> {
    return this.save({ apiKey: undefined })
  }

  // Compatibility method for existing imports
  async set(partial: Partial<Settings>): Promise<Settings> {
    return this.save(partial)
  }
}

// Transitional named instance to keep current imports working
export const settingsRepo = new SettingsRepository(db)
