import type { Result, Game } from '../../domain/types'
import type EmbeddingsRepository from '../../infrastructure/repositories/embeddingsRepo'
import type GamesRepository from '../../infrastructure/repositories/gamesRepo'
import OpenAIClient from '../../infrastructure/openai/OpenAIClient'
import { topKByCosine } from '../../infrastructure/vector/similarity'
import { QUERY_MAX_FACTS_PER_GAME, QUERY_REASON_MAX_CHARS } from '../../infrastructure/config/constants'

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

export default class QueryService {
  constructor(
    private readonly embeddingsRepo: EmbeddingsRepository,
    private readonly gamesRepo: GamesRepository,
    private readonly openAI: OpenAIClient
  ) {}

  async runQuery(
    question: string,
    K: number,
    opts?: { useAll?: boolean },
    signal?: AbortSignal
  ): Promise<Result<{ matches: MappedMatch[]; meta: QueryMeta }>> {
    if (!question.trim()) return { ok: false, code: 'ERROR', message: 'Question is empty' }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { ok: false, code: 'ERROR', message: 'You are offline. Connect to the internet to run a query.' }
    }

    try {
      // 1) Ensure embeddings exist
      const embeddings = await this.embeddingsRepo.listAllVectors()
      const embeddingsCount = embeddings.length
      if (embeddingsCount === 0) {
        return { ok: false, code: 'NO_EMBEDDINGS', message: 'No embeddings available. Build the index first.' }
      }

      // 2) Determine effective K and mode
      const useAll = !!opts?.useAll
      const kEff = Math.max(1, Math.min(K, embeddingsCount))
      if (DEBUG) console.debug('QueryService.runQuery()', { K, embeddingsCount, kEff, useAll })

      // 3) Embed the question
      const embRes = await this.openAI.embedTexts([question], signal)
      if (!embRes.ok) {
        const map: Record<string, string> = {
          TIMEOUT: 'The request to OpenAI timed out.',
          NETWORK: 'Network error talking to OpenAI.',
          RATE_LIMIT: 'Rate limit hit. Try again shortly.',
          SERVER: 'OpenAI server error.',
          UNAUTHORIZED: 'Unauthorized. Check your API key.',
          INVALID_KEY: 'Invalid OpenAI API key.',
          BAD_REQUEST: 'Bad request to OpenAI.',
        }
        return { ok: false, code: embRes.code, message: map[embRes.code] || embRes.message || 'Query failed' }
      }
      const [qVec] = embRes.value.vectors

      // 4) Similarity ranking
      const vectorItems = embeddings.map(e => ({ id: e.gameId, v: e.vector }))
      const top = useAll
        ? topKByCosine(qVec, vectorItems, embeddingsCount)
        : topKByCosine(qVec, vectorItems, kEff)

      // 5) Build candidates payload
      const games = await Promise.all(top.map(t => this.gamesRepo.getById(t.id)))
      const candidates = games.map((g, idx) => {
        const score = top[idx].score
        if (!g) return null
        const facts: string[] = []
        facts.push(g.platform)
        if (g.tags?.length) facts.push('tags: ' + g.tags.slice(0,8).join(', '))
        if (g.details?.genres?.length) facts.push('genres: ' + g.details.genres.slice(0,5).join(', '))
        if (g.details?.features?.length) facts.push('features: ' + g.details.features.slice(0,6).join(', '))
        const factsStr = facts.join(' | ')
        const clampedFacts = factsStr.length > QUERY_MAX_FACTS_PER_GAME ? (factsStr.slice(0, QUERY_MAX_FACTS_PER_GAME) + '…') : factsStr
        return { id: g.id, title: g.title, score: Number(score.toFixed(4)), facts: clampedFacts }
      }).filter(Boolean) as {id:string,title:string,score:number,facts:string}[]

      const userPrompt = [
        `Question: ${question}`,
        `Candidates: ${JSON.stringify(candidates)}`
      ].join('\n')

      // 6) Chat
      const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now())
      const chatRes = await this.openAI.chatStrictJSON(SYSTEM_PROMPT, userPrompt, signal)
      if (!chatRes.ok) {
        const map: Record<string, string> = {
          TIMEOUT: 'The request to OpenAI timed out.',
          NETWORK: 'Network error talking to OpenAI.',
          RATE_LIMIT: 'Rate limit hit. Try again shortly.',
          SERVER: 'OpenAI server error.',
          UNAUTHORIZED: 'Unauthorized. Check your API key.',
          INVALID_KEY: 'Invalid OpenAI API key.',
          BAD_REQUEST: 'Bad request to OpenAI.',
        }
        return { ok: false, code: chatRes.code, message: map[chatRes.code] || chatRes.message || 'Query failed' }
      }

      const modelJson = chatRes.value
      const matchesTotal = modelJson.matches.length
      const mapped = await Promise.all(modelJson.matches.map(async m => {
        const g = await this.gamesRepo.getById(m.id)
        const reason = m.reason.length > QUERY_REASON_MAX_CHARS ? (m.reason.slice(0, QUERY_REASON_MAX_CHARS) + '…') : m.reason
        return g ? ({ id: m.id, score: m.score, reason, game: g } as MappedMatch) : null
      }))
      const ordered = (mapped.filter(Boolean) as MappedMatch[]).sort((a, b) => b.score - a.score)
      const mappedCount = ordered.length
      const unmappedCount = matchesTotal - mappedCount
      const elapsedMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)

      return {
        ok: true,
        value: {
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
      }
    } catch (e: any) {
      if (DEBUG) console.error(e)
      return { ok: false, code: 'ERROR', message: e?.message || 'Query failed' }
    }
  }
}