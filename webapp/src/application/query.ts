import { embedTexts, chatStrictJSON } from '../infrastructure/openai/client'
import { embeddingsRepo } from '../infrastructure/repositories/embeddingsRepo'
import { gamesRepo } from '../infrastructure/repositories/gamesRepo'
import { topKByCosine } from '../infrastructure/vector/similarity'
import { settingsRepo } from '../infrastructure/repositories/settingsRepo'

const SYSTEM_PROMPT = 'You are an assistant that selects matching games from the provided candidate list and returns only valid JSON.'

export type QueryResult =
  | { ok: true, results: any[] }
  | { ok: false, code: 'NO_EMBEDDINGS' | 'NO_API_KEY' | 'ERROR', message?: string }

export async function runQuery(question: string, K: number): Promise<QueryResult> {
  if (!question.trim()) return { ok: false, code: 'ERROR', message: 'Question is empty' }
  const all = await embeddingsRepo.getAll()
  if (!all.length) return { ok: false, code: 'NO_EMBEDDINGS' }

  const s = await settingsRepo.get()
  if (!s.apiKey) return { ok: false, code: 'NO_API_KEY' }

  try {
    const [qVec] = await embedTexts([question])
    const top = topKByCosine(qVec, all.map(e => ({ id: e.gameId, v: e.vector })), Math.min(K, all.length))

    const games = await Promise.all(top.map(t => gamesRepo.getById(t.id)))
    const candidates = games.map((g, idx) => {
      const score = top[idx].score
      if (!g) return null
      const facts: string[] = []
      facts.push(g.platform)
      if (g.tags?.length) facts.push('tags: ' + g.tags.slice(0,8).join(', '))
      if (g.details?.genres?.length) facts.push('genres: ' + g.details.genres.slice(0,5).join(', '))
      if (g.details?.features?.length) facts.push('features: ' + g.details.features.slice(0,6).join(', '))
      return { id: g.id, title: g.title, score: Number(score.toFixed(4)), facts: facts.join(' | ') }
    }).filter(Boolean) as {id:string,title:string,score:number,facts:string}[]

    const userPrompt = [
      `Question: ${question}`,
      `Candidates: ${JSON.stringify(candidates)}`
    ].join('\n')

    const result = await chatStrictJSON(SYSTEM_PROMPT, userPrompt)
    const matches = await Promise.all(result.matches.map(async m => {
      const g = await gamesRepo.getById(m.id)
      return g ? { ...m, game: g } : null
    }))
    const ordered = matches.filter(Boolean).sort((a: any, b: any) => b.score - a.score) as any[]
    return { ok: true, results: ordered }
  } catch (e: any) {
    console.error(e)
    return { ok: false, code: 'ERROR', message: e?.message || 'Query failed' }
  }
}