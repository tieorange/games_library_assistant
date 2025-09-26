import { useEffect, useState } from 'react'
import { gamesRepo } from '../../infrastructure/repositories/gamesRepo'
import { embeddingsRepo } from '../../infrastructure/repositories/embeddingsRepo'

export function useLiveCounts(intervalMs = 1500) {
  const [games, setGames] = useState(0)
  const [embeddings, setEmbeddings] = useState(0)

  useEffect(() => {
    let mounted = true
    const tick = async () => {
      const [gc, ec] = await Promise.all([gamesRepo.count(), embeddingsRepo.count()])
      if (mounted) { setGames(gc); setEmbeddings(ec) }
    }
    tick()
    const id = setInterval(tick, intervalMs)
    return () => { mounted = false; clearInterval(id) }
  }, [intervalMs])

  return { games, embeddings }
}
export async function refreshCounts(): Promise<{ games: number, embeddings: number }> {
  const [gc, ec] = await Promise.all([gamesRepo.count(), embeddingsRepo.count()])
  return { games: gc, embeddings: ec }
}