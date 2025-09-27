import { makeAutoObservable, runInAction } from 'mobx'
import type RootStore from './RootStore'
import ImportService from '../../../application/services/ImportService'
import EmbeddingService from '../../../application/services/EmbeddingService'
import { isOnline } from '../../../infrastructure/net/network'
import type { Game } from '../../../domain/types'
import { buildGameText } from '../../../domain/text'
import { sha256Hex } from '../../../infrastructure/vector/text'
import GameDetailsService from '../../../application/services/GameDetailsService'
import CloudSyncService from '../../../application/services/CloudSyncService'

type Filters = { platform: 'All' | 'PS5' | 'PS4'; psPlus: boolean }
type SortKey = 'title' | 'lastPlayed_desc' | 'purchased_desc'
type Progress = { completed: number; total: number }

export default class LibraryStore {
  // Observables
  importing = false
  embeddingRunning = false
  progress: Progress = { completed: 0, total: 0 }
  filters: Filters = { platform: 'All', psPlus: false }
  searchTerm = ''
  sort: SortKey = 'title'
  counts = { games: 0, embeddings: 0 }
  pending = 0
  list: Game[] = []
  private detailsPromise: Promise<void> | null = null
  private queuedForDetails: Game[] = []

  private ac: AbortController | null = null

  constructor(
    private readonly root: RootStore,
    private readonly importService: ImportService,
    private readonly embeddingService: EmbeddingService,
    private readonly detailsService: GameDetailsService,
    private readonly cloudSync: CloudSyncService
  ) {
    makeAutoObservable(this, { shown: false }, { autoBind: true })
    this.refreshCounts()
    this.loadList()
    this.recalcPending()
  }

  // Derived list with filters/sort
  get shown(): Game[] {
    let arr = this.list.slice()
    if (this.filters.platform !== 'All') arr = arr.filter(g => g.platform === this.filters.platform)
    if (this.filters.psPlus) arr = arr.filter(g => g.psPlus)
    const q = this.searchTerm.trim().toLowerCase()
    if (q) {
      const tokens = Array.from(new Set(q.split(/\s+/).filter(Boolean)))
      if (tokens.length) {
        arr = arr.filter(g => {
          const haystack = (
            [
              g.title,
              g.platform ?? '',
              g.librarySource ?? '',
              g.mediaType ?? '',
              g.tags?.join(' ') ?? '',
              g.details?.genres?.join(' ') ?? '',
              g.details?.features?.join(' ') ?? '',
              g.details?.shortDescription ?? '',
            ]
              .join(' ')
              .toLowerCase()
          )
          return tokens.every(token => haystack.includes(token))
        })
      }
    }
    if (this.sort === 'title') {
      arr.sort((a, b) => a.title.localeCompare(b.title))
    } else if (this.sort === 'lastPlayed_desc') {
      arr.sort((a, b) => (b.lastPlayed || '').localeCompare(a.lastPlayed || ''))
    } else if (this.sort === 'purchased_desc') {
      arr.sort((a, b) => (b.purchaseDate || '').localeCompare(a.purchaseDate || ''))
    }
    return arr
  }

  setFilters(f: Partial<Filters>) {
    this.filters = { ...this.filters, ...f }
  }
  setSort(sort: SortKey) { this.sort = sort }
  setSearch(term: string) { this.searchTerm = term }
  resetFilters() {
    this.filters = { platform: 'All', psPlus: false }
    this.searchTerm = ''
  }

  async loadList() {
    const games = await this.root.gamesRepo.getAll()
    runInAction(() => { this.list = games })
    this.ensureDetails(games)
  }

  async refreshCounts() {
    const [games, embeddings] = await Promise.all([
      this.root.gamesRepo.count(),
      this.root.embeddingsRepo.count(),
    ])
    runInAction(() => { this.counts = { games, embeddings } })
  }

  async recalcPending() {
    try {
      const s = await this.root.settingsRepo.get()
      // Build text-hash map for all games currently in list (ensure loaded)
      if (this.list.length === 0) await this.loadList()
      const map = new Map<string, string>()
      for (const g of this.list) {
        const text = buildGameText(g)
        const textHash = await sha256Hex(text)
        map.set(g.id, textHash)
      }
      const res = await this.embeddingService.ensureMissingOrStale(map)
      if (res.ok) {
        runInAction(() => { this.pending = res.value.ids.length })
      }
    } catch {
      // ignore compute errors for pending
    }
  }

  private ensureDetails(games: Game[]) {
    if (!games.length) return
    if (this.detailsPromise) {
      this.queuedForDetails = games
      return
    }
    this.detailsPromise = this.detailsService
      .enrichGames(games)
      .then(async updated => {
        if (updated > 0) {
          const refreshed = await this.root.gamesRepo.getAll()
          runInAction(() => { this.list = refreshed })
          await this.recalcPending()
          await this.syncRemote()
        }
      })
      .finally(() => {
        this.detailsPromise = null
        if (this.queuedForDetails.length) {
          const queued = this.queuedForDetails
          this.queuedForDetails = []
          this.ensureDetails(queued)
        }
      })
  }

  async importJson(fileOrJson: File | unknown) {
    try {
      this.importing = true
      let payload: unknown = fileOrJson
      if (typeof File !== 'undefined' && fileOrJson instanceof File) {
        const text = await fileOrJson.text()
        payload = JSON.parse(text)
      }
      const res = await this.importService.importPayload(payload)
      if (!res.ok) {
        return res
      }
      await Promise.all([this.loadList(), this.refreshCounts(), this.recalcPending()])
      await this.syncRemote()
      return res
    } finally {
      runInAction(() => { this.importing = false })
    }
  }

  rebuildEmbeddings() {
    if (!isOnline()) return Promise.resolve({ ok: false, code: 'OFFLINE', message: 'You are offline' } as const)
    this.embeddingRunning = true
    this.progress = { completed: 0, total: 0 }
    this.ac = new AbortController()
    const signal = this.ac.signal
    return this.embeddingService.ensureAllEmbeddings(signal, (completed: number, total: number) => {
      runInAction(() => { this.progress = { completed, total } })
    }).finally(async () => {
      runInAction(() => { this.embeddingRunning = false; this.ac = null })
      await Promise.all([this.refreshCounts(), this.recalcPending()])
    })
  }

  cancelEmbeddings() {
    this.ac?.abort()
  }

  async clearData() {
    await this.root.gamesRepo.clear()
    await this.root.embeddingsRepo.clear()
    runInAction(() => {
      this.list = []
      this.counts = { games: 0, embeddings: 0 }
      this.pending = 0
      this.progress = { completed: 0, total: 0 }
    })
    await this.syncRemote()
  }

  private async syncRemote() {
    const uid = this.root.authStore?.user?.uid
    if (!uid) return
    const res = await this.cloudSync.syncLocalToRemote(uid)
    if (!res.ok) {
      console.warn('Cloud sync push failed', res.message)
    }
  }
}
