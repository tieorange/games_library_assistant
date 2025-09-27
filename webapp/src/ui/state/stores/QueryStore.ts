import { makeAutoObservable, runInAction } from 'mobx'
import type RootStore from './RootStore'
import QueryService from '../../../application/services/QueryService'
import { isOnline } from '../../../infrastructure/net/network'

type Match = { id: string; score: number; reason: string; game: any }
type Meta = {
  kRequested: number; kUsed: number; embeddingsCount: number; matchesTotal: number;
  mappedCount: number; unmappedCount: number; elapsedMs: number; useAll: boolean
}

export default class QueryStore {
  // Observables
  question = ''
  useAll = true
  K = 50
  running = false
  canceled = false
  result: { matches: Match[]; meta: Meta } | null = null
  error: string | null = null

  private ac: AbortController | null = null

  constructor(
    private readonly root: RootStore,
    private readonly queryService: QueryService
  ) {
    makeAutoObservable(this, {}, { autoBind: true })
  }

  setQuestion(q: string) { this.question = q }
  setUseAll(v: boolean) { this.useAll = v }
  setK(v: number) { this.K = Math.max(1, Math.min(100, Math.floor(v))) }

  async run() {
    if (!isOnline()) {
      this.error = 'You are offline. Connect to the internet to run a query.'
      return { ok: false as const, code: 'OFFLINE', message: this.error }
    }
    // Gate on key
    const s = await this.root.settingsRepo.get()
    if (!s.apiKey) {
      this.error = 'OpenAI API key missing. Set it in Settings.'
      return { ok: false as const, code: 'NO_API_KEY', message: this.error }
    }
    try {
      this.running = true
      this.canceled = false
      this.result = null
      this.error = null
      this.ac = new AbortController()
      const out = await this.queryService.runQuery(this.question, this.K, { useAll: this.useAll }, this.ac.signal)
      if (!out.ok) {
        if (this.ac.signal.aborted) {
          runInAction(() => { this.canceled = true })
          return { ok: false as const, code: 'CANCELED', message: 'Canceled' }
        }
        runInAction(() => { this.error = out.message || 'Query failed' })
        return out
      }
      runInAction(() => { this.result = out.value })
      return out
    } finally {
      runInAction(() => { this.running = false; this.ac = null })
    }
  }

  cancel() {
    this.ac?.abort()
  }
}