import React, { useEffect } from 'react'
import { observer } from 'mobx-react-lite'
import { useToast } from '../state/toast'
import { Card } from '../components/Card'
import { ScoreBar } from '../components/ScoreBar'
import { Progress } from '../components/Progress'
import { useStores } from '../state/StoreProvider'

function highlight(text: string, query: string): React.ReactNode {
  const q = query.trim().toLowerCase()
  if (!q) return text
  const tokens = Array.from(new Set(q.split(/\s+/).filter(Boolean)))
  if (!tokens.length) return text
  const re = new RegExp(`(${tokens.map(t => t.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')).join('|')})`, 'ig')
  const parts = text.split(re)
  return parts.map((p, i) =>
    re.test(p) ? (
      <mark key={i} className="bg-yellow-2 00 dark:bg-yellow-800 rounded px-0.5">{p}</mark>
    ) : (
      <span key={i}>{p}</span>
    )
  )
}

export const QueryPage = observer(function QueryPageImpl() {
  const toast = useToast()
  const { queryStore, settingsStore, libraryStore } = useStores()

  useEffect(() => {
    // Load settings into memory for OpenAIClient getters
    settingsStore.load()
  }, [])

  const canRun =
    settingsStore.apiKeyPresent &&
    libraryStore.counts.embeddings > 0 &&
    queryStore.question.trim().length > 0 &&
    !queryStore.running &&
    !settingsStore.offline

  async function onRun() {
    const res = await queryStore.run()
    if (!('ok' in res) || res.ok) return
    if (res.code === 'NO_API_KEY') {
      toast.push({ kind: 'error', text: 'Set your OpenAI API key in Settings to compute embeddings and run queries.' })
    } else if (res.code === 'OFFLINE') {
      toast.push({ kind: 'info', text: 'You are offline. Connect to the internet to run a query.' })
    } else if (res.code === 'NO_EMBEDDINGS') {
      toast.push({ kind: 'error', text: 'No embeddings available. Build the index first.' })
    } else {
      toast.push({ kind: 'error', text: queryStore.error || 'Query failed' })
    }
  }

  async function indexNow() {
    const p = await libraryStore.rebuildEmbeddings()
    // We surface progress via store, just notify completion result lightly
    if ((p as any)?.ok === false) {
      toast.push({ kind: 'error', text: (p as any).message || 'Indexing failed' })
    } else {
      toast.push({ kind: 'success', text: 'Indexing started' })
    }
  }

  const meta = queryStore.result?.meta
  const results = queryStore.result?.matches || []

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-md border p-3 bg-white dark:bg-gray-900">
        <input
          className="flex-1 border rounded px-3 py-2"
          placeholder="What do you want to play?"
          value={queryStore.question}
          onChange={(e: any) => queryStore.setQuestion(e.target.value)}
        />
        <div className="flex items-center gap-3">
          <label className="text-sm flex items-center gap-2">
            <input type="checkbox" checked={queryStore.useAll} onChange={(e: any) => queryStore.setUseAll(e.target.checked)} />
            Use all embeddings
          </label>
          {!queryStore.useAll && (
            <>
              <label className="text-sm w-24">K: {queryStore.K}</label>
              <input
                type="range"
                min={1}
                max={100}
                value={queryStore.K}
                onChange={(e: any) => queryStore.setK(Number(e.target.value))}
                className="flex-1"
              />
            </>
          )}
          {!queryStore.running ? (
            <button onClick={onRun} disabled={!canRun} className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50 flex items-center gap-2">
              <span>Run</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button onClick={() => queryStore.cancel()} className="px-3 py-2 rounded bg-gray-600 text-white">Cancel</button>
              <div className="text-sm text-gray-700 dark:text-gray-300">Running…</div>
            </div>
          )}
        </div>
        {queryStore.useAll ? (
          <div className="text-xs text-gray-600 dark:text-gray-300">We’ll use all {libraryStore.counts.embeddings} embeddings.</div>
        ) : (
          <div className="text-xs text-gray-600 dark:text-gray-300">We’ll use up to {Math.min(queryStore.K, libraryStore.counts.embeddings)} candidates from your available embeddings.</div>
        )}
      </div>

      {!settingsStore.apiKeyPresent && (
        <div className="text-sm text-red-600">
          Set your OpenAI API key in Settings to compute embeddings and run queries. <a href="/settings" className="underline text-blue-600">Open Settings</a>
        </div>
      )}

      {settingsStore.offline && (
        <div className="text-sm text-yellow-700">You are offline.</div>
      )}

      {libraryStore.embeddingRunning && (
        <Progress value={libraryStore.progress.completed} max={Math.max(1, libraryStore.progress.total)} label="Building embeddings…" />
      )}

      {settingsStore.apiKeyPresent && libraryStore.counts.games > 0 && libraryStore.counts.embeddings === 0 && !libraryStore.embeddingRunning && (
        <div className="flex items-center gap-2 rounded border p-3 bg-amber-50 dark:bg-amber-900/20">
          <div className="text-xl">🧱</div>
          <div className="text-sm text-yellow-700 dark:text-amber-300 flex-1">
            No embeddings yet. Build them now?
          </div>
          <button onClick={indexNow} disabled={libraryStore.embeddingRunning} className="px-3 py-1 rounded bg-amber-600 text-white disabled:opacity-50">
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
            footer={<div className="truncate">{highlight(r.reason, queryStore.question)}</div>}
          />
        ))}
      </div>
    </div>
  )
})