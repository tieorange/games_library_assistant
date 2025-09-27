import { makeAutoObservable, runInAction } from 'mobx'
import type RootStore from './RootStore'
import type SettingsService from '../../../application/services/SettingsService'
import OpenAIClient from '../../../infrastructure/openai/OpenAIClient'
import { subscribeOnlineStatus, isOnline } from '../../../infrastructure/net/network'
import type { ModelOptions } from '../../../domain/types'

export default class SettingsStore {
  private unsubscribeNet: (() => void) | null = null

  // Observables
  apiKeyPresent = false
  models: ModelOptions = { embeddingModel: 'text-embedding-3-small', reasoningModel: 'gpt-4o-mini' }
  isTesting = false
  offline = !isOnline()

  constructor(
    private readonly root: RootStore,
    private readonly settingsService: SettingsService,
    private readonly openAI: OpenAIClient
  ) {
    makeAutoObservable(this, {}, { autoBind: true })
    this.unsubscribeNet = subscribeOnlineStatus((online) => {
      this.offline = !online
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
    if (this.offline) return { ok: false, code: 'OFFLINE', message: 'You are offline' } as const
    this.isTesting = true
    try {
      const res = await this.settingsService.testKey(this.openAI)
      return res
    } finally {
      runInAction(() => { this.isTesting = false })
    }
  }
}