import React, { useState } from 'react'
import { runQuery } from '../../application/query'
import { useToast } from '../state/toast'
import { useLiveCounts } from '../hooks/useLiveCounts'
import { getSettings } from '../../application/settings'

export function QueryPage() {
  const toast = useToast()
  const counts = useLiveCounts()
  const [q, setQ] = useState('')
  const [k, setK] = useState(50)
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<any[]>([])

  async function onRun() {
    try {
      setLoading(true)
      const s = await getSettings()
      if (!s.apiKey) {
        toast.push({ kind: 'error', text: 'Set OpenAI API key in Settings' })
        return
      }
      if (!counts.embeddings) {
        toast.push({ kind: 'error', text: 'No embeddings available. Import library first.' })
        return
      }
      const K = Math.max(10, Math.min(100, k))
      const out = await runQuery(q, K)
      setResults(out)
    } catch (e: any) {
      console.error(e)
      toast.push({ kind: 'error', text: e.message || 'Query failed' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row gap-2">
        <input className="flex-1 border rounded px-3 py-2" placeholder="What do you want to play?" value={q} onChange={e => setQ(e.target.value)} />
        <input type="number" min={10} max={100} value={k} onChange={e => setK(Number(e.target.value))} className="w-24 border rounded px-3 py-2"/>
        <button onClick={onRun} disabled={loading} className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50">Run</button>
      </div>
      {!counts.embeddings && <div className="text-sm text-red-600">No embeddings found. Import your library in Library page.</div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {results.map((r: any) => (
          <div key={r.game.id} className="bg-white border rounded overflow-hidden flex gap-3 p-3">
            {r.game.imageUrl ? <img src={r.game.imageUrl} alt={r.game.title} className="w-16 h-16 object-cover rounded"/> : <div className="w-16 h-16 bg-gray-200 rounded"/>}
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