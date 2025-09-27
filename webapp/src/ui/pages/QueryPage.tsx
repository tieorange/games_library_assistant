import React, { useEffect, useState } from 'react'
import { runQuery } from '../../application/query'
import { useToast } from '../state/toast'
import { useLiveCounts } from '../hooks/useLiveCounts'
import { getSettings } from '../../application/settings'
import { ensureEmbeddingsForAll } from '../../application/embeddingIndex'
import { isValidApiKey } from '../../infrastructure/openai/client'
import { Card } from '../components/Card'
import { ScoreBar } from '../components/ScoreBar'
import { Progress } from '../components/Progress'
import { createCancelable } from '../../application/cancellation'

function highlight(text: string, query: string): React.ReactNode {
  const q = query.trim().toLowerCase()
  if (!q) return text
  const tokens = Array.from(new Set(q.split(/\s+/).filter(Boolean)))
  if (!tokens.length) return text
  const re = new RegExp(`(${tokens.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'ig')
  const parts = text.split(re)
  return parts.map((p, i) =>
    re.test(p) ? (
      <mark key={i} className="bg-yellow-200 dark:bg-yellow-800 rounded px-0.5">{p}</mark>
    ) : (
      <span key={i}>{p}</span>
    )
  )
}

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
  const [meta, setMeta] = useState<{
    kRequested: number; kUsed: number; embeddingsCount: number; matchesTotal: number; mappedCount: number; unmappedCount: number; elapsedMs: number; useAll: boolean
  } | null>(null)
  const [cancelCtl, setCancelCtl] = useState<ReturnType<typeof createCancelable> | null>(null)
  const [canceledAtMs, setCanceledAtMs] = useState<number | null>(null)
  const [startMs, setStartMs] = useState<number | null>(null)

  const [useAll, setUseAll] = useState<boolean>(() => {
    const v = localStorage.getItem('query_use_all')
    return v === null ? true : v === '1'
  })

  useEffect(() => {
    localStorage.setItem('query_use_all', useAll ? '1' : '0')
  }, [useAll])

  useEffect(() => {
    ;(async () => {
      const s = await getSettings()
      setHasKey(isValidApiKey(s.apiKey || ''))
    })()
  }, [])


  async function onRun() {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      toast.push({ kind: 'info', text: 'You are offline. Connect to the internet to run a query.' })
      return
    }
    try {
      setLoading(true)
      setMeta(null)
      setResults([])
      setCanceledAtMs(null)
      const c = createCancelable()
      setCancelCtl(c)
      setStartMs(performance.now())
      const out = await runQuery(q, Math.max(1, Math.min(100, k)), { useAll, signal: c.signal })
      if (!out.ok) {
        if (c.signal.aborted) {
          const dur = performance.now() - (startMs ?? performance.now())
          setCanceledAtMs(dur)
          toast.push({ kind: 'info', text: `Query canceled after ${Math.round(dur/1000)}s` })
          return
        }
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
      setResults(out.matches)
      setMeta(out.meta)
      setInvalidKey(false)
    } catch (e: any) {
      if (cancelCtl?.signal.aborted) {
        const dur = performance.now() - (startMs ?? performance.now())
        setCanceledAtMs(dur)
        toast.push({ kind: 'info', text: `Query canceled after ${Math.round(dur/1000)}s` })
      } else {
        console.error(e)
        toast.push({ kind: 'error', text: e.message || 'Query failed' })
      }
    } finally {
      setLoading(false)
      setCancelCtl(null)
    }
  }

  function onCancel() {
    cancelCtl?.cancel()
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

  const online = typeof navigator === 'undefined' ? true : navigator.onLine
  const canRun = !!hasKey && counts.embeddings > 0 && q.trim().length > 0 && !loading && online

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-md border p-3 bg-white dark:bg-gray-900">
        <input className="flex-1 border rounded px-3 py-2" placeholder="What do you want to play?" value={q} onChange={(e: any) => setQ(e.target.value)} />
        <div className="flex items-center gap-3">
          <label className="text-sm flex items-center gap-2">
            <input type="checkbox" checked={useAll} onChange={(e: any) => setUseAll(e.target.checked)} />
            Use all embeddings
          </label>
          {!useAll && (
            <>
              <label className="text-sm w-24">K: {k}</label>
              <input type="range" min={1} max={100} value={k} onChange={(e: any) => setK(Number(e.target.value))} className="flex-1"/>
            </>
          )}
          {!loading ? (
            <button onClick={onRun} disabled={!canRun} className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50 flex items-center gap-2">
              <span>Run</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button onClick={onCancel} className="px-3 py-2 rounded bg-gray-600 text-white">Cancel</button>
              <div className="text-sm text-gray-700 dark:text-gray-300">Running…</div>
            </div>
          )}
        </div>
        {useAll ? (
          <div className="text-xs text-gray-600 dark:text-gray-300">We’ll use all {counts.embeddings} embeddings.</div>
        ) : (
          <div className="text-xs text-gray-600 dark:text-gray-300">We’ll use up to {Math.min(k, counts.embeddings)} candidates from your available embeddings.</div>
        )}
      </div>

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

      {indexing && <Progress value={progress.embedded} max={Math.max(1, progress.total)} label="Building embeddings…" />}

      {hasKey && counts.games > 0 && counts.embeddings === 0 && !indexing && (
        <div className="flex items-center gap-2 rounded border p-3 bg-amber-50 dark:bg-amber-900/20">
          <div className="text-xl">🧱</div>
          <div className="text-sm text-yellow-700 dark:text-amber-300 flex-1">
            No embeddings yet. Build them now?
          </div>
          <button onClick={indexNow} disabled={indexing || invalidKey} className="px-3 py-1 rounded bg-amber-600 text-white disabled:opacity-50">
            Index now
          </button>
        </div>
      )}

      {meta && results.length > 0 && (
        <div className="text-xs text-gray-700 dark:text-gray-300 space-y-0.5">
          <div className="font-medium">{meta.mappedCount} matches</div>
          <div>
            Used {meta.kUsed} of {meta.embeddingsCount} embeddings • {meta.matchesTotal} model matches
            {meta.unmappedCount > 0 && <> • {meta.unmappedCount} unmatched filtered</>}
          </div>
        </div>
      )}

      <div className="text-xs text-gray-500">Note: Some images may fail to load due to source CORS; this does not affect results.</div>

      <div className="grid grid-cols-1 gap-3">
        {results.map((r: any) => (
          <Card
            key={r.game.id}
            title={r.game.title}
            imageUrl={r.game.imageUrl}
            platform={r.game.platform}
            storeUrl={r.game.storeUrl}
            tags={r.game.details?.genres || r.game.tags}
            right={<div className="w-28"><ScoreBar value={r.score} /></div>}
            footer={<div className="truncate">{highlight(r.reason, q)}</div>}
          />
        ))}
      </div>
    </div>
  )
}