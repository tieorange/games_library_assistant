import React, { useMemo, useState } from 'react'
import { FileDrop } from '../components/FileDrop'
import { useToast } from '../state/toast'
import { importPayload } from '../../application/import'
import { gamesRepo } from '../../infrastructure/repositories/gamesRepo'
import { useLiveCounts } from '../hooks/useLiveCounts'
import { ensureEmbeddingsForAll } from '../../application/embeddingIndex'
import { settingsRepo } from '../../infrastructure/repositories/settingsRepo'
import { embeddingsRepo } from '../../infrastructure/repositories/embeddingsRepo'
import { buildGameText } from '../../domain/text'
import { sha256Hex } from '../../infrastructure/vector/text'

export function LibraryPage() {
  const toast = useToast()
  const [loading, setLoading] = useState(false)
  const [list, setList] = useState<Awaited<ReturnType<typeof gamesRepo.getAll>>>([])
  const [filter, setFilter] = useState('')
  const counts = useLiveCounts()
  const [indexing, setIndexing] = useState(false)
  const [progress, setProgress] = useState({ embedded: 0, total: 0 })
  const [pending, setPending] = useState(0)
  const [invalidKey, setInvalidKey] = useState(false)

  const filtered = useMemo(() => {
    const q = filter.toLowerCase()
    return list.filter(g =>
      (g.title + ' ' + g.tags.join(' ') + ' ' + (g.details?.genres?.join(' ') ?? '')).toLowerCase().includes(q)
    )
  }, [list, filter])

  const loadList = async () => setList(await gamesRepo.getAll())

  async function recalcPending() {
    const [games, settings] = await Promise.all([gamesRepo.getAll(), settingsRepo.get()])
    const textHashMap = new Map<string, string>()
    for (const g of games) {
      const text = buildGameText(g)
      const textHash = await sha256Hex(text)
      textHashMap.set(g.id, textHash)
    }
    const missing = await embeddingsRepo.findMissingOrStale(textHashMap, settings.embeddingModel)
    setPending(missing.length)
  }

  async function rebuildEmbeddings() {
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
      recalcPending()
    }
  }

  async function handleFile(f: File) {
    try {
      setLoading(true)
      const text = await f.text()
      const json = JSON.parse(text)
      const res = await importPayload(json)
      await loadList()
      toast.push({ kind: 'success', text: `Imported ${res.upserted} games; embeddings computed: ${res.embedded}` })
      // Kick off indexing (progress UI) if there are still pending items
      const s = await settingsRepo.get()
      if (s.apiKey) {
        await rebuildEmbeddings()
      }
    } catch (e: any) {
      console.error(e)
      toast.push({ kind: 'error', text: e.message || 'Import failed' })
    } finally {
      setLoading(false)
    }
  }

  React.useEffect(() => {
    loadList()
    recalcPending()
  }, [])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm text-gray-600">Games: {counts.games} | Embeddings: {counts.embeddings}</div>
        <input className="border rounded px-3 py-2 w-64" placeholder="Filter by text" value={filter} onChange={(e: any) => setFilter(e.target.value)} />
      </div>

      {invalidKey && (
        <div className="flex items-center gap-2 text-red-600">
          <div className="text-sm">Invalid OpenAI API key. Update it in Settings.</div>
          <a href="/settings" className="px-3 py-1 rounded bg-blue-600 text-white">Fix in Settings</a>
        </div>
      )}

      {pending > 0 && (
        <div className="flex items-center gap-2">
          <div className="text-sm text-yellow-700">Embeddings missing/stale for {pending} games.</div>
          <button onClick={rebuildEmbeddings} disabled={indexing || invalidKey} className="px-3 py-1 rounded bg-amber-600 text-white disabled:opacity-50">
            {indexing ? `Indexing ${progress.embedded}/${progress.total}` : 'Rebuild embeddings'}
          </button>
        </div>
      )}

      <div className="text-xs text-gray-500">Note: Some images may fail to load due to source CORS; this does not affect functionality.</div>

      <FileDrop onFile={handleFile} />
      {loading && <div className="text-sm text-gray-600">Processing... This may take a while.</div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {filtered.map((g: any) => (
          <div key={g.id} className="bg-white border rounded overflow-hidden flex gap-3 p-3">
            {g.imageUrl ? <img src={g.imageUrl} alt={g.title} className="w-16 h-16 object-cover rounded" referrerPolicy="no-referrer" /> : <div className="w-16 h-16 bg-gray-200 rounded"/>}
            <div className="min-w-0">
              <div className="font-semibold truncate">{g.title}</div>
              <div className="text-xs text-gray-600">{g.platform} · {g.librarySource} · {g.mediaType}{g.psPlus ? ' · PS Plus' : ''}</div>
              <div className="text-xs text-gray-700 truncate">{g.details?.genres?.join(', ')}</div>
              {g.storeUrl && <a href={g.storeUrl} target="_blank" rel="noreferrer" className="text-xs text-blue-600 underline">Store</a>}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}