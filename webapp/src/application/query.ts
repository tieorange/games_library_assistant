import { embedTexts, chatStrictJSON } from '../infrastructure/openai/client'
import { embeddingsRepo } from '../infrastructure/repositories/embeddingsRepo'
import { gamesRepo } from '../infrastructure/repositories/gamesRepo'
import { topKByCosine } from '../infrastructure/vector/similarity'
import { settingsRepo } from '../infrastructure/repositories/settingsRepo'
import type { Game } from '../domain/types'

const DEBUG = false
const SYSTEM_PROMPT = `You are an assistant that ranks candidate games.

Return ONLY valid JSON matching exactly this schema:
{"matches":[{"id":"<candidate id>","score":0.0,"reason":"brief reason using provided facts"}]}

Rules:
- The top-level object MUST have only the "matches" key.
- Use only candidate ids provided.
- Include 3-10 items depending on relevance; scores must be 0..1.
- Keep "reason" concise and based on candidate facts.
- No markdown, no additional keys, no prose. JSON only.`

export type MappedMatch = { id: string; score: number; reason: string; game: Game }

export type QueryMeta = {
  kRequested: number
  kUsed: number
  embeddingsCount: number
  matchesTotal: number
  mappedCount: number
  unmappedCount: number
  elapsedMs: number
  useAll: boolean
}

export type QueryResult =
  | { ok: true; matches: MappedMatch[]; meta: QueryMeta }
  | { ok: false; code: 'NO_EMBEDDINGS' | 'NO_API_KEY' | 'ERROR'; message?: string }

export async function runQuery(question: string, K: number, opts?: { useAll?: boolean }): Promise<QueryResult> {
  if (!question.trim()) return { ok: false, code: 'ERROR', message: 'Question is empty' }

  try {
    // 1) Load settings/apiKey; friendly error if missing
    const s = await settingsRepo.get()
    if (!s.apiKey) {
      return { ok: false, code: 'NO_API_KEY', message: 'OpenAI API key missing. Set it in Settings.' }
    }

    // 2) Load embeddings count first to avoid heavy reads when empty
    const embeddingsCount = await embeddingsRepo.count()
    if (embeddingsCount === 0) {
      return { ok: false, code: 'NO_EMBEDDINGS', message: 'No embeddings available. Build the index first.' }
    }

    // 3) Determine mode (all vs top-K) and clamp K
    const useAll = !!opts?.useAll
    const kEff = Math.max(1, Math.min(K, embeddingsCount))
    if (DEBUG) console.debug('runQuery()', { K, embeddingsCount, kEff, useAll })
    
    // 4) Fetch all embeddings for KNN
    const all = await embeddingsRepo.getAll()
    
    // 5) Embed the question
    const [qVec] = await embedTexts([question])
    
    // 6) Similarity ranking; collect either top-K or ALL sorted by cosine similarity
    const vectorItems = all.map(e => ({ id: e.gameId, v: e.vector }))
    const top = useAll
      ? topKByCosine(qVec, vectorItems, embeddingsCount)
      : topKByCosine(qVec, vectorItems, kEff)

    // 7) Build candidate payload for the chat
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

    const t0 = performance.now()
    const modelJson = await chatStrictJSON(SYSTEM_PROMPT, userPrompt)
    const matchesTotal = modelJson.matches.length
    const mapped = await Promise.all(modelJson.matches.map(async m => {
      const g = await gamesRepo.getById(m.id)
      return g ? { ...m, game: g } as MappedMatch : null
    }))
    const ordered = (mapped.filter(Boolean) as MappedMatch[]).sort((a, b) => b.score - a.score)
    const mappedCount = ordered.length
    const unmappedCount = matchesTotal - mappedCount
    const elapsedMs = Math.round(performance.now() - t0)

    return {
      ok: true,
      matches: ordered,
      meta: {
        kRequested: K,
        kUsed: useAll ? embeddingsCount : kEff,
        embeddingsCount,
        matchesTotal,
        mappedCount,
        unmappedCount,
        elapsedMs,
        useAll
      }
    }
  } catch (e: any) {
    console.error(e)
    return { ok: false, code: 'ERROR', message: e?.message || 'Query failed' }
  }
}