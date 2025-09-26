import { Game, Settings } from '../../domain/types'

export type GameRow = {
  id: string
  game: Game
  updatedAt: number
}

export type EmbeddingRow = {
  gameId: string
  vector: number[]
  model: string
  updatedAt: number
  textHash: string
}

export type SettingsRow = Settings

export const DB_NAME = 'games_library_assistant'
export const DB_VERSION = 1