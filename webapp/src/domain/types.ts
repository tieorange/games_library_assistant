export type Platform = 'PS5' | 'PS4'

export type Players = {
  min?: number
  max?: number
  mode?: 'single' | 'coop' | 'multiplayer'
}

export type GameDetails = {
  shortDescription?: string
  features?: string[]
  players?: Players
  genres?: string[]
}

export type Game = {
  id: string
  title: string
  platform: Platform
  mediaType: string
  psPlus: boolean
  purchaseDate?: string
  lastPlayed?: string
  imageUrl?: string
  storeUrl?: string
  librarySource: string
  tags: string[]
  details?: GameDetails
}

export type UserProfile = {
  uid: string
  displayName?: string
  email?: string
  photoURL?: string
}

export type Settings = {
  id: 'default'
  apiKey?: string
  embeddingModel: string
  reasoningModel: string
}

export type ModelOptions = {
  embeddingModel: string
  reasoningModel: string
}

export type ImportPayloadArray = Game[]
export type ImportPayloadObject = {
  version: string
  exportedAt?: string
  games: Game[]
}
export type ImportPayload = ImportPayloadArray | ImportPayloadObject

export type EmbeddingRecord = {
  gameId: string
  vector: number[]
  model: string
  updatedAt: number
  textHash: string
}

/**
 * Result normalization primitive used across application layer and infra wrappers.
 */
export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; code: string; message: string }
