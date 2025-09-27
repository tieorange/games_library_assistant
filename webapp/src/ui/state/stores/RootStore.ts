import GamesRepository from '../../../infrastructure/repositories/gamesRepo'
import EmbeddingsRepository from '../../../infrastructure/repositories/embeddingsRepo'
import SettingsRepository, { DEFAULT_SETTINGS } from '../../../infrastructure/repositories/settingsRepo'
import OpenAIClient from '../../../infrastructure/openai/OpenAIClient'
import GamebrainClient from '../../../infrastructure/gamebrain/GamebrainClient'

import SettingsService from '../../../application/services/SettingsService'
import ImportService from '../../../application/services/ImportService'
import EmbeddingService from '../../../application/services/EmbeddingService'
import QueryService from '../../../application/services/QueryService'
import GameDetailsService from '../../../application/services/GameDetailsService'

// Stores (created later in this refactor)
import SettingsStore from './SettingsStore'
import LibraryStore from './LibraryStore'
import QueryStore from './QueryStore'

export default class RootStore {
  // Infrastructure
  readonly gamesRepo: GamesRepository
  readonly embeddingsRepo: EmbeddingsRepository
  readonly settingsRepo: SettingsRepository
  readonly gamebrainClient: GamebrainClient

  // OpenAI client wired via accessors
  readonly openAI: OpenAIClient

  // Application services
  readonly settingsService: SettingsService
  readonly importService: ImportService
  readonly embeddingService: EmbeddingService
  readonly queryService: QueryService
  readonly gameDetailsService: GameDetailsService

  // UI stores
  readonly settingsStore: SettingsStore
  readonly libraryStore: LibraryStore
  readonly queryStore: QueryStore

  // Synchronously accessible key/models for OpenAI client
  private currentKey: string | undefined
  private currentModels: { embeddingModel: string; reasoningModel: string }

  constructor() {
    // Repositories
    this.gamesRepo = new GamesRepository()
    this.embeddingsRepo = new EmbeddingsRepository()
    this.settingsRepo = new SettingsRepository()
    this.gamebrainClient = new GamebrainClient()

    // In-memory mirrors used by OpenAIClient getters
    this.currentKey = undefined
    this.currentModels = {
      embeddingModel: DEFAULT_SETTINGS.embeddingModel,
      reasoningModel: DEFAULT_SETTINGS.reasoningModel,
    }

    // OpenAI client accepts sync getters (kept in-memory and updated by SettingsStore actions)
    this.openAI = new OpenAIClient(
      () => this.currentKey,
      () => this.currentModels
    )

    // Services
    this.settingsService = new SettingsService(this.settingsRepo)
    this.importService = new ImportService(this.gamesRepo, this.embeddingsRepo)
    this.embeddingService = new EmbeddingService(this.embeddingsRepo, this.gamesRepo, this.openAI, this.settingsRepo)
    this.queryService = new QueryService(this.embeddingsRepo, this.gamesRepo, this.openAI)
    this.gameDetailsService = new GameDetailsService(this.gamesRepo, this.gamebrainClient)

    // Stores
    this.settingsStore = new SettingsStore(this, this.settingsService, this.openAI)
    this.libraryStore = new LibraryStore(this, this.importService, this.embeddingService, this.gameDetailsService)
    this.queryStore = new QueryStore(this, this.queryService)
  }

  // Called by SettingsStore after loading/saving settings
  setInMemoryKeyAndModels(key: string | undefined, models: { embeddingModel: string; reasoningModel: string }) {
    this.currentKey = key
    this.currentModels = models
  }
}
