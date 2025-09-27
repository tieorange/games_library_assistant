import { makeAutoObservable, runInAction } from 'mobx'
import type RootStore from './RootStore'
import type SettingsService from '../../../application/services/SettingsService'
import OpenAIClient from '../../../infrastructure/openai/OpenAIClient'
import { subscribeOnlineStatus, isOnline } from '../../../infrastructure/net/network'
import type { ModelOptions } from '../../../domain/types'

function buildKeyPreview(key?: string): string | null {
  if (!key) return null
  if (key.length <= 12) return key
  return `${key.slice(0, 6)}…${key.slice(-4)}`
}

type TestSnapshot = { ok: boolean; timestamp: number; message?: string }

export default class SettingsStore {
  private unsubscribeNet: (() => void) | null = null

  // Observables
  apiKeyPresent = false
  keyPreview: string | null = null
  models: ModelOptions = { embeddingModel: 'text-embedding-3-small', reasoningModel: 'gpt-4o-mini' }
  isTesting = false
  offline = !isOnline()
  lastTest: TestSnapshot | null = null

  constructor(
    private readonly root: RootStore,
    private readonly settingsService: SettingsService,
    private readonly openAI: OpenAIClient
  ) {
    makeAutoObservable(this, {}, { autoBind: true })
    this.unsubscribeNet = subscribeOnlineStatus((online) => {
      this.offline = !online
    })
    this.load().catch(err => {
      if (import.meta.env.DEV) {
        console.warn('Failed to load settings', err)
      }
    })
  }

  dispose() {
    this.unsubscribeNet?.()
    this.unsubscribeNet = null
  }

  async load() {
    const s = await this.settingsService.getSettings()
    runInAction(() => {
      this.apiKeyPresent = !!s.apiKey
      this.keyPreview = buildKeyPreview(s.apiKey)
      this.models = { embeddingModel: s.embeddingModel, reasoningModel: s.reasoningModel }
    })
    this.root.setInMemoryKeyAndModels(s.apiKey, this.models)
  }

  async saveKey(key: string) {
    const res = await this.settingsService.saveApiKey(key)
    if (!res.ok) return res
    const s = res.value
    runInAction(() => {
      this.apiKeyPresent = !!s.apiKey
      this.keyPreview = buildKeyPreview(s.apiKey)
      this.lastTest = null
    })
    this.root.setInMemoryKeyAndModels(s.apiKey, { embeddingModel: s.embeddingModel, reasoningModel: s.reasoningModel })
    return res
  }

  async clearKey() {
    const res = await this.settingsService.clearKey()
    if (!res.ok) return res
    const s = res.value
    runInAction(() => {
      this.apiKeyPresent = false
      this.keyPreview = null
      this.lastTest = null
    })
    this.root.setInMemoryKeyAndModels(undefined, { embeddingModel: s.embeddingModel, reasoningModel: s.reasoningModel })
    return res
  }

  async setModels(embeddingModel: string, reasoningModel: string) {
    const res = await this.settingsService.setModels(embeddingModel, reasoningModel)
    if (!res.ok) return res
    const s = res.value
    runInAction(() => {
      this.models = { embeddingModel: s.embeddingModel, reasoningModel: s.reasoningModel }
    })
    this.root.setInMemoryKeyAndModels(s.apiKey, this.models)
    return res
  }

  async testKey() {
    if (this.offline) {
      const res = { ok: false, code: 'OFFLINE', message: 'You are offline' } as const
      runInAction(() => {
        this.lastTest = { ok: false, timestamp: Date.now(), message: res.message }
      })
      return res
    }
    this.isTesting = true
    try {
      const res = await this.settingsService.testKey(this.openAI)
      runInAction(() => {
        this.lastTest = res.ok
          ? { ok: true, timestamp: Date.now(), message: 'API key verified successfully' }
          : { ok: false, timestamp: Date.now(), message: res.message }
      })
      return res
    } finally {
      runInAction(() => { this.isTesting = false })
    }
  }
}
