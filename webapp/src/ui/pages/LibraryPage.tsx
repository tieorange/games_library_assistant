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
import { Chip } from '../components/Chip'
import { Select } from '../components/Select'
import { Card } from '../components/Card'
import { Progress } from '../components/Progress'
import { Skeleton } from '../components/Skeleton'
import type { Game } from '../../domain/types'
import { createCancelable } from '../../application/cancellation'

type SortKey = 'title' | 'lastPlayed_desc' | 'purchased_desc'

export function LibraryPage() {
  const toast = useToast()
  const [loading, setLoading] = useState(false)
  const [list, setList] = useState<Awaited<ReturnType<typeof gamesRepo.getAll>>>([])
  const [platform, setPlatform] = useState<'All' | 'PS5' | 'PS4'>('All')
  const [psPlusOnly, setPsPlusOnly] = useState(false)
  const [sort, setSort] = useState<SortKey>('title')
  const counts = useLiveCounts()
  const [indexing, setIndexing] = useState(false)
  const [progress, setProgress] = useState({ embedded: 0, total: 0 })
  const [pending, setPending] = useState(0)
  const [invalidKey, setInvalidKey] = useState(false)
  const [cancelCtl, setCancelCtl] = useState<ReturnType<typeof createCancelable> | null>(null)

  const shown = useMemo(() => {
    let arr = list.slice()
    if (platform !== 'All') arr = arr.filter(g => g.platform === platform)
    if (psPlusOnly) arr = arr.filter(g => g.psPlus)
    if (sort === 'title') {
      arr.sort((a, b) => a.title.localeCompare(b.title))
    } else if (sort === 'lastPlayed_desc') {
      arr.sort((a, b) => (b.lastPlayed || '').localeCompare(a.lastPlayed || ''))
    } else if (sort === 'purchased_desc') {
      arr.sort((a, b) => (b.purchaseDate || '').localeCompare(a.purchaseDate || ''))
    }
    return arr
  }, [list, platform, psPlusOnly, sort])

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
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      toast.push({ kind: 'info', text: 'You are offline. Connect to the internet to build embeddings.' })
      return
    }
    setIndexing(true)
    setProgress({ embedded: 0, total: 0 })
    const c = createCancelable()
    setCancelCtl(c)
    try {
      const res = await ensureEmbeddingsForAll((done, total) => setProgress({ embedded: done, total }), { signal: c.signal })
      if (res.canceled) {
        toast.push({ kind: 'info', text: `Indexing canceled at ${res.embedded}/${res.total}` })
      } else if (res.missingKey) {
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
      setCancelCtl(null)
      recalcPending()
    }
  }

  function cancelIndexing() {
    cancelCtl?.cancel()
  }

  async function handleFile(f: File) {
    try {
      setLoading(true)
      const text = await f.text()
      const json = JSON.parse(text)
      const res = await importPayload(json)
      if (!res.ok) {
        toast.push({ kind: 'error', text: res.message || 'Import failed' })
        return
      }
      const v = res.value
      await loadList()
      toast.push({ kind: 'success', text: `Imported ${v.upserted} games; embeddings computed: ${v.embedded}` })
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
      {/* Controls */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Chip label="All" active={platform === 'All'} onClick={() => setPlatform('All')} />
          <Chip label="PS5" active={platform === 'PS5'} onClick={() => setPlatform('PS5')} />
          <Chip label="PS4" active={platform === 'PS4'} onClick={() => setPlatform('PS4')} />
          <Chip label="PS Plus" active={psPlusOnly} onClick={() => setPsPlusOnly((v: boolean) => !v)} />
          <div className="ml-auto">
            <Select
              label="Sort"
              value={sort}
              onChange={v => setSort(v as SortKey)}
              options={[
                { label: 'Title A–Z', value: 'title' },
                { label: 'Last Played (desc)', value: 'lastPlayed_desc' },
                { label: 'Purchased (desc)', value: 'purchased_desc' },
              ]}
            />
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <FileDrop onFile={handleFile} />
          {pending > 0 && !indexing && (
            <button
              onClick={rebuildEmbeddings}
              disabled={invalidKey}
              className="px-3 py-2 rounded bg-amber-600 text-white disabled:opacity-50"
            >
              Rebuild embeddings ({pending})
            </button>
          )}
          {indexing && (
            <>
              <button
                onClick={cancelIndexing}
                className="px-3 py-2 rounded bg-gray-600 text-white"
              >
                Cancel
              </button>
              <div className="text-sm text-gray-700 dark:text-gray-300">
                Indexing {progress.embedded}/{progress.total}
              </div>
            </>
          )}
          <div className="ml-auto text-xs text-gray-600 dark:text-gray-400">
            Games: {counts.games} • Embeddings: {counts.embeddings}
          </div>
        </div>

        {invalidKey && (
          <div className="flex items-center gap-2 text-red-600">
            <div className="text-sm">Invalid OpenAI API key. Update it in Settings.</div>
            <a href="/settings" className="px-3 py-1 rounded bg-blue-600 text-white">Fix in Settings</a>
          </div>
        )}
        {indexing && (
          <Progress value={progress.embedded} max={Math.max(1, progress.total)} label="Building embeddings…" />
        )}
      </div>

      <div className="text-xs text-gray-500">Note: Some images may fail to load due to source CORS; this does not affect functionality.</div>

      {/* Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {(loading || indexing) &&
          Array.from({ length: 6 }).map((_, i) => (
            <div key={'sk' + i} className="border border-gray-200 dark:border-gray-700 rounded-lg p-3">
              <div className="flex gap-3">
                <Skeleton className="w-20 h-20 rounded" />
                <div className="flex-1 min-w-0">
                  <Skeleton className="h-4 w-2/3 mb-2" />
                  <Skeleton className="h-3 w-1/2 mb-1" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            </div>
          ))}
        {!loading &&
          !indexing &&
          shown.map((g: Game) => (
            <Card
              key={g.id}
              title={g.title}
              imageUrl={g.imageUrl}
              platform={g.platform}
              storeUrl={g.storeUrl}
              tags={g.details?.genres || g.tags}
              footer={
                <span className="text-xs">
                  {g.librarySource} · {g.mediaType}
                  {g.psPlus ? ' · PS Plus' : ''}
                </span>
              }
            />
          ))}
      </div>
    </div>
  )
}