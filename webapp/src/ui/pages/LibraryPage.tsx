import React, { useMemo, useState } from 'react'
import { FileDrop } from '../components/FileDrop'
import { useToast } from '../state/toast'
import { importPayload } from '../../application/import'
import { gamesRepo } from '../../infrastructure/repositories/gamesRepo'
import { useLiveCounts } from '../hooks/useLiveCounts'

export function LibraryPage() {
  const toast = useToast()
  const [loading, setLoading] = useState(false)
  const [list, setList] = useState<Awaited<ReturnType<typeof gamesRepo.getAll>>>([])
  const [filter, setFilter] = useState('')
  const counts = useLiveCounts()

  const filtered = useMemo(() => {
    const q = filter.toLowerCase()
    return list.filter(g =>
      (g.title + ' ' + g.tags.join(' ') + ' ' + (g.details?.genres?.join(' ') ?? '')).toLowerCase().includes(q)
    )
  }, [list, filter])

  const loadList = async () => setList(await gamesRepo.getAll())

  async function handleFile(f: File) {
    try {
      setLoading(true)
      const text = await f.text()
      const json = JSON.parse(text)
      const res = await importPayload(json)
      await loadList()
      toast.push({ kind: 'success', text: `Imported ${res.upserted} games; embeddings computed: ${res.embedded}` })
    } catch (e: any) {
      console.error(e)
      toast.push({ kind: 'error', text: e.message || 'Import failed' })
    } finally {
      setLoading(false)
    }
  }

  React.useEffect(() => { loadList() }, [])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm text-gray-600">Games: {counts.games} | Embeddings: {counts.embeddings}</div>
        <input className="border rounded px-3 py-2 w-64" placeholder="Filter by text" value={filter} onChange={e => setFilter(e.target.value)} />
      </div>
      <FileDrop onFile={handleFile} />
      {loading && <div className="text-sm text-gray-600">Processing... This may take a while.</div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {filtered.map(g => (
          <div key={g.id} className="bg-white border rounded overflow-hidden flex gap-3 p-3">
            {g.imageUrl ? <img src={g.imageUrl} alt={g.title} className="w-16 h-16 object-cover rounded"/> : <div className="w-16 h-16 bg-gray-200 rounded"/>}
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