// UI-only types and helpers

export type MatchView = {
  id: string
  score: number
  reason: string
  // denormalized render fields
  title: string
  imageUrl?: string
  storeUrl?: string
}

export type ImportResult = {
  upserted: number
  embedded: number
}