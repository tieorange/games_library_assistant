import type { Game, GameDetails, Players, Result } from '../../domain/types'
import GamesRepository from '../../infrastructure/repositories/gamesRepo'
import FirebaseGamesRepository from '../../infrastructure/firebase/gamesRepo'

function mergeDetails(remote?: GameDetails, local?: GameDetails): GameDetails | undefined {
  if (!remote && !local) return undefined
  const out: GameDetails = {}
  if (remote?.shortDescription) out.shortDescription = remote.shortDescription
  if (local?.shortDescription) out.shortDescription = local.shortDescription

  const genres = new Set<string>()
  remote?.genres?.forEach(g => { if (g) genres.add(g) })
  local?.genres?.forEach(g => { if (g) genres.add(g) })
  if (genres.size > 0) out.genres = Array.from(genres)

  const features = new Set<string>()
  remote?.features?.forEach(f => { if (f) features.add(f) })
  local?.features?.forEach(f => { if (f) features.add(f) })
  if (features.size > 0) out.features = Array.from(features)

  const players: Players = {}
  const applyPlayers = (p?: Players) => {
    if (!p) return
    if (typeof p.min === 'number') players.min = p.min
    if (typeof p.max === 'number') players.max = p.max
    if (p.mode) players.mode = p.mode
  }
  applyPlayers(remote?.players)
  applyPlayers(local?.players)
  if (Object.keys(players).length > 0) {
    out.players = players
  }

  return Object.keys(out).length ? out : undefined
}

function mergeGame(remote: Game | undefined, local: Game | undefined): Game {
  if (!remote && !local) throw new Error('mergeGame requires at least one game')
  const base: Game = { ...(remote ?? local!) }
  const src = local ?? remote!
  base.id = src.id
  base.title = src.title
  base.platform = src.platform
  base.mediaType = src.mediaType
  base.psPlus = src.psPlus
  base.purchaseDate = local?.purchaseDate ?? remote?.purchaseDate
  base.lastPlayed = local?.lastPlayed ?? remote?.lastPlayed
  base.librarySource = local?.librarySource ?? remote?.librarySource ?? base.librarySource
  base.imageUrl = local?.imageUrl ?? remote?.imageUrl
  base.storeUrl = local?.storeUrl ?? remote?.storeUrl

  const tags = new Set<string>()
  remote?.tags?.forEach(t => { if (t) tags.add(t) })
  local?.tags?.forEach(t => { if (t) tags.add(t) })
  base.tags = Array.from(tags)

  const details = mergeDetails(remote?.details, local?.details)
  base.details = details

  return base
}

export default class CloudSyncService {
  private queue: Promise<void> = Promise.resolve()

  constructor(
    private readonly localRepo: GamesRepository,
    private readonly remoteRepo: FirebaseGamesRepository
  ) {}

  private enqueue<T>(task: () => Promise<T>): Promise<Result<T>> {
    const run = this.queue
      .catch(() => undefined)
      .then(async () => {
        try {
          const value = await task()
          return { ok: true as const, value }
        } catch (err: any) {
          return {
            ok: false as const,
            code: String(err?.code || 'SYNC_ERROR'),
            message: err?.message || 'Sync failed',
          }
        }
      })
    this.queue = run.then(() => undefined, () => undefined)
    return run
  }

  async mergeLocalAndRemote(uid: string): Promise<Result<{ merged: number }>> {
    return this.enqueue(async () => {
      const [local, remote] = await Promise.all([
        this.localRepo.getAll(),
        this.remoteRepo.listAll(uid).catch(() => [] as Game[]),
      ])
      const map = new Map<string, Game>()
      for (const game of remote) {
        map.set(game.id, game)
      }
      for (const game of local) {
        const existing = map.get(game.id)
        map.set(game.id, mergeGame(existing, game))
      }
      const merged = Array.from(map.values())
      await this.localRepo.upsertMany(merged)
      await this.remoteRepo.replaceAll(uid, merged)
      return { merged: merged.length }
    })
  }

  async syncLocalToRemote(uid: string): Promise<Result<{ pushed: number }>> {
    return this.enqueue(async () => {
      const games = await this.localRepo.getAll()
      await this.remoteRepo.replaceAll(uid, games)
      return { pushed: games.length }
    })
  }

  async clearRemote(uid: string): Promise<Result<void>> {
    return this.enqueue(async () => {
      await this.remoteRepo.clearAll(uid)
      return undefined
    })
  }
}
