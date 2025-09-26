import React, { useEffect, useState } from 'react'
import { runQuery } from '../../application/query'
import { useToast } from '../state/toast'
import { useLiveCounts } from '../hooks/useLiveCounts'
import { getSettings } from '../../application/settings'
import { ensureEmbeddingsForAll } from '../../application/embeddingIndex'
import { isValidApiKey } from '../../infrastructure/openai/client'

export function QueryPage() {
  const toast = useToast()
  const counts = useLiveCounts()
  const [q, setQ] = useState('')
  const [k, setK] = useState(50)
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<any[]>([])
  const [hasKey, setHasKey] = useState<boolean | null>(null)
  const [invalidKey, setInvalidKey] = useState(false)
  const [indexing, setIndexing] = useState(false)
  const [progress, setProgress] = useState({ embedded: 0, total: 0 })

  useEffect(() => {
    ;(async () => {
      const s = await getSettings()
      setHasKey(isValidApiKey(s.apiKey || ''))
    })()
  }, [])

  async function onRun() {
    try {
      setLoading(true)
      const Kclamped = Math.max(1, Math.min(100, k))
      const out = await runQuery(q, Kclamped)
      if (!out.ok) {
        if (out.code === 'NO_API_KEY') {
          toast.push({ kind: 'error', text: 'Set your OpenAI API key in Settings to compute embeddings and run queries.' })
        } else if (out.code === 'NO_EMBEDDINGS') {
          toast.push({ kind: 'error', text: 'No embeddings available. Build the index first.' })
        } else if (out.message && out.message.includes('Invalid OpenAI API key')) {
          setInvalidKey(true)
          toast.push({ kind: 'error', text: 'Invalid OpenAI API key. Update it in Settings.' })
        } else {
          toast.push({ kind: 'error', text: out.message || 'Query failed' })
        }
        return
      }
      setResults(out.results)
      setInvalidKey(false)
    } catch (e: any) {
      console.error(e)
      toast.push({ kind: 'error', text: e.message || 'Query failed' })
    } finally {
      setLoading(false)
    }
  }

  async function indexNow() {
    setIndexing(true)
    setProgress({ embedded: 0, total: 0 })
    try {
      const res = await ensureEmbeddingsForAll((done, total) => setProgress({ embedded: done, total }))
      if (res.missingKey) {
        toast.push({ kind: 'error', text: 'Set your OpenAI API key in Settings to compute embeddings and run queries.' })
      } else if (res.invalidKey) {
        setInvalidKey(true)
        toast.push({ kind: 'error', text: 'Invalid OpenAI API key. Update it in Settings.' })
      } else {
        toast.push({ kind: 'success', text: `Indexed ${res.embedded}/${res.total} embeddings` })
      }
    } catch (e: any) {
      console.error(e)
      toast.push({ kind: 'error', text: e.message || 'Indexing failed' })
    } finally {
      setIndexing(false)
    }
  }

  const canRun = !!hasKey && counts.embeddings > 0 && q.trim().length > 0 && !loading

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row gap-2">
        <input className="flex-1 border rounded px-3 py-2" placeholder="What do you want to play?" value={q} onChange={(e: any) => setQ(e.target.value)} />
        <input type="number" min={1} max={100} value={k} onChange={(e: any) => setK(Number(e.target.value))} className="w-24 border rounded px-3 py-2"/>
        <button onClick={onRun} disabled={!canRun} className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50 flex items-center gap-2">
          {loading && (
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path>
            </svg>
          )}
          <span>{loading ? 'Running' : 'Run'}</span>
        </button>
      </div>
      <div className="text-xs text-gray-600">We’ll use up to {Math.min(k, counts.embeddings)} candidates from your available embeddings.</div>

      {hasKey === false && (
        <div className="text-sm text-red-600">
          Set your OpenAI API key in Settings to compute embeddings and run queries. <a href="/settings" className="underline text-blue-600">Open Settings</a>
        </div>
      )}

      {invalidKey && (
        <div className="flex items-center gap-2 text-red-600">
          <div className="text-sm">Invalid OpenAI API key. Update it in Settings.</div>
          <a href="/settings" className="px-3 py-1 rounded bg-blue-600 text-white">Open Settings</a>
        </div>
      )}

      {hasKey && counts.games > 0 && counts.embeddings === 0 && (
        <div className="flex items-center gap-2">
          <div className="text-sm text-yellow-700">No embeddings yet. Build them now?</div>
          <button onClick={indexNow} disabled={indexing || invalidKey} className="px-3 py-1 rounded bg-amber-600 text-white disabled:opacity-50">
            {indexing ? `Indexing ${progress.embedded}/${progress.total}` : 'Index now'}
          </button>
        </div>
      )}

      <div className="text-xs text-gray-500">Note: Some images may fail to load due to source CORS; this does not affect results.</div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {results.map((r: any) => (
          <div key={r.game.id} className="bg-white border rounded overflow-hidden flex gap-3 p-3">
            {r.game.imageUrl ? <img src={r.game.imageUrl} alt={r.game.title} className="w-16 h-16 object-cover rounded" referrerPolicy="no-referrer" /> : <div className="w-16 h-16 bg-gray-200 rounded"/>}
            <div className="min-w-0">
              <div className="font-semibold truncate">{r.game.title}</div>
              <div className="text-xs text-gray-600">Score: {r.score.toFixed(3)}</div>
              <div className="text-xs text-gray-700 truncate">{r.reason}</div>
              {r.game.storeUrl && <a href={r.game.storeUrl} target="_blank" rel="noreferrer" className="text-xs text-blue-600 underline">Store</a>}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}