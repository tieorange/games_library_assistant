import { db, withTx } from '../db/db'
import type { Settings } from '../../domain/types'

const DEFAULT_SETTINGS: Settings = {
  id: 'default',
  embeddingModel: 'text-embedding-3-small',
  reasoningModel: 'gpt-4o-mini',
}

export const settingsRepo = {
  async get(): Promise<Settings> {
    const s = await db.settings.get('default')
    if (!s) {
      await db.settings.put(DEFAULT_SETTINGS)
      return DEFAULT_SETTINGS
    }
    return { ...DEFAULT_SETTINGS, ...s }
  },
  async set(partial: Partial<Settings>): Promise<Settings> {
    const curr = await settingsRepo.get()
    const updated = { ...curr, ...partial }
    await withTx('rw', async () => {
      await db.settings.put(updated)
    })
    return updated
  }
}