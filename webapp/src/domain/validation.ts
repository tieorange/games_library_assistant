import { z } from 'zod'

const playersSchema = z.object({
  min: z.number().int().nonnegative(),
  max: z.number().int().positive(),
  mode: z.enum(['single','coop','multiplayer'])
}).partial().refine(
  (v: { min?: number; max?: number }) =>
    (v.min === undefined && v.max === undefined) ||
    (typeof v.min === 'number' && typeof v.max === 'number' && v.max >= v.min),
  { message: 'players.max must be >= players.min' }
)

const detailsSchema = z.object({
  shortDescription: z.string().optional(),
  features: z.array(z.string()).optional(),
  players: playersSchema.optional(),
  genres: z.array(z.string()).optional()
})

const gameSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  platform: z.enum(['PS5','PS4']),
  mediaType: z.string(),
  psPlus: z.boolean(),
  purchaseDate: z.string().optional(),
  lastPlayed: z.string().optional(),
  imageUrl: z.string().url().optional(),
  storeUrl: z.string().url().optional(),
  librarySource: z.string(),
  tags: z.array(z.string()).default([]),
  details: detailsSchema.optional(),
})

const arrayPayloadSchema = z.array(gameSchema)
const objectPayloadSchema = z.object({
  version: z.string().default('1.0.0'),
  exportedAt: z.string().optional(),
  games: z.array(gameSchema)
})

export function parseImportPayload(input: unknown) {
  const objResult = objectPayloadSchema.safeParse(input)
  if (objResult.success) {
    return objResult.data.games
  }
  const arrResult = arrayPayloadSchema.safeParse(input)
  if (arrResult.success) {
    return arrResult.data
  }
  throw new Error('Invalid import file format')
}

export const strictJsonMatchesSchema = z.object({
  matches: z.array(z.object({
    id: z.string(),
    score: z.number(),
    reason: z.string()
  }))
})