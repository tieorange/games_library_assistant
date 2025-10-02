import { makeAutoObservable, runInAction } from 'mobx'
import type RootStore from './RootStore'
import QueryService from '../../../application/services/QueryService'
import { isOnline } from '../../../infrastructure/net/network'

type Match = { id: string; score: number; reason: string; game: any }
type Meta = {
  kRequested: number; kUsed: number; embeddingsCount: number; matchesTotal: number;
  mappedCount: number; unmappedCount: number; elapsedMs: number; useAll: boolean
}

type HistoryEntry = {
  question: string
  timestamp: number
  useAll: boolean
  k: number
}

const HISTORY_STORAGE_KEY = 'gba:query:history'

export default class QueryStore {
  // Observables
  question = ''
  useAll = true
  K = 50
  running = false
  canceled = false
  result: { matches: Match[]; meta: Meta } | null = null
  error: string | null = null
  history: HistoryEntry[] = []

  private ac: AbortController | null = null

  constructor(
    private readonly root: RootStore,
    private readonly queryService: QueryService
  ) {
    makeAutoObservable(this, {}, { autoBind: true })
    this.history = this.loadHistory()
  }

  setQuestion(q: string) { this.question = q }
  setUseAll(v: boolean) { this.useAll = v }
  setK(v: number) { this.K = Math.max(1, Math.min(100, Math.floor(v))) }
  setRunning(value: boolean) { this.running = value }
  setResult(value: { matches: Match[]; meta: Meta } | null) { this.result = value }
  applyHistory(entry: HistoryEntry) {
    runInAction(() => {
      this.question = entry.question
      this.useAll = entry.useAll
    })
    this.setK(entry.k)
  }
  removeHistoryEntry(question: string) {
    runInAction(() => {
      this.history = this.history.filter(item => item.question !== question)
    })
    this.saveHistory()
  }

  async run() {
    if (!isOnline()) {
      runInAction(() => {
        this.error = 'You are offline. Connect to the internet to run a query.'
      })
      return { ok: false as const, code: 'OFFLINE', message: this.error }
    }
    // Gate on key
    const s = await this.root.settingsRepo.get()
    if (!s.apiKey) {
      runInAction(() => {
        this.error = 'OpenAI API key missing. Set it in Settings.'
      })
      return { ok: false as const, code: 'NO_API_KEY', message: this.error }
    }
    try {
      runInAction(() => {
        this.setRunning(true)
        this.canceled = false
        this.setResult(null)
        this.error = null
        this.ac = new AbortController()
      })
      const ac = this.ac!
      const out = await this.queryService.runQuery(this.question, this.K, { useAll: this.useAll }, ac.signal)
      if (!out.ok) {
        if (ac.signal.aborted) {
          runInAction(() => { this.canceled = true })
          return { ok: false as const, code: 'CANCELED', message: 'Canceled' }
        }
        runInAction(() => { this.error = out.message || 'Query failed' })
        return out
      }
      runInAction(() => { this.setResult(out.value) })
      this.addToHistory({
        question: this.question.trim(),
        timestamp: Date.now(),
        useAll: this.useAll,
        k: this.K,
      })
      return out
    } finally {
      runInAction(() => { this.setRunning(false); this.ac = null })
    }
  }

  cancel() {
    this.ac?.abort()
  }

  private loadHistory(): HistoryEntry[] {
    if (typeof window === 'undefined') return []
    try {
      const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY)
      if (!raw) return []
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed
        .map((item: any) => ({
          question: typeof item?.question === 'string' ? item.question : '',
          timestamp: typeof item?.timestamp === 'number' ? item.timestamp : Date.now(),
          useAll: typeof item?.useAll === 'boolean' ? item.useAll : true,
          k: Math.max(1, Math.min(100, typeof item?.k === 'number' ? Math.floor(item.k) : 50)),
        }))
        .filter(entry => entry.question.trim().length > 0)
        .slice(0, 10)
    } catch {
      return []
    }
  }

  private saveHistory() {
    if (typeof window === 'undefined') return
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(this.history.slice(0, 10)))
    } catch {
      // ignore quota/storage errors
    }
  }

  private addToHistory(entry: HistoryEntry) {
    const question = entry.question.trim()
    if (!question) return
    runInAction(() => {
      const existingIndex = this.history.findIndex(item => item.question.toLowerCase() === question.toLowerCase())
      if (existingIndex !== -1) {
        this.history.splice(existingIndex, 1)
      }
      this.history = [{ ...entry, question }, ...this.history].slice(0, 10)
    })
    this.saveHistory()
  }
}
