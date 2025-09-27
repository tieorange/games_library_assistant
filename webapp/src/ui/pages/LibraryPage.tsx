import React from 'react'
import { observer } from 'mobx-react-lite'
import { FileDrop } from '../components/FileDrop'
import { useToast } from '../state/toast'
import { Chip } from '../components/Chip'
import { Select } from '../components/Select'
import { Card } from '../components/Card'
import { Progress } from '../components/Progress'
import { Skeleton } from '../components/Skeleton'
import type { Game } from '../../domain/types'
import { useStores } from '../state/StoreProvider'

type SortKey = 'title' | 'lastPlayed_desc' | 'purchased_desc'

export const LibraryPage = observer(function LibraryPageImpl() {
  const toast = useToast()
  const { libraryStore } = useStores()

  async function handleFile(f: File) {
    try {
      const res = await libraryStore.importJson(f)
      if (!res.ok) {
        toast.push({ kind: 'error', text: res.message || 'Import failed' })
        return
      }
      const v = res.value as { newGames: number; updated: number }
      toast.push({ kind: 'success', text: `Imported ${v.newGames} new, updated ${v.updated}` })
      if (libraryStore.pending > 0) {
        toast.push({ kind: 'info', text: `You have ${libraryStore.pending} games to embed.` })
      }
    } catch (e: any) {
      console.error(e)
      toast.push({ kind: 'error', text: e?.message || 'Import failed' })
    }
  }

  async function rebuildEmbeddings() {
    const p = await libraryStore.rebuildEmbeddings()
    if ((p as any)?.ok === false) {
      const err = p as any
      toast.push({ kind: err.code === 'OFFLINE' ? 'info' : 'error', text: err.message || 'Indexing failed' })
    } else {
      toast.push({ kind: 'info', text: 'Indexing started' })
    }
  }

  function cancelIndexing() {
    libraryStore.cancelEmbeddings()
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Controls */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Chip label="All" active={libraryStore.filters.platform === 'All'} onClick={() => libraryStore.setFilters({ platform: 'All' })} />
          <Chip label="PS5" active={libraryStore.filters.platform === 'PS5'} onClick={() => libraryStore.setFilters({ platform: 'PS5' })} />
          <Chip label="PS4" active={libraryStore.filters.platform === 'PS4'} onClick={() => libraryStore.setFilters({ platform: 'PS4' })} />
          <Chip label="PS Plus" active={libraryStore.filters.psPlus} onClick={() => libraryStore.setFilters({ psPlus: !libraryStore.filters.psPlus })} />
          <div className="ml-auto">
            <Select
              label="Sort"
              value={libraryStore.sort}
              onChange={v => libraryStore.setSort(v as SortKey)}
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
          {libraryStore.pending > 0 && !libraryStore.embeddingRunning && (
            <button
              onClick={rebuildEmbeddings}
              className="px-3 py-2 rounded bg-amber-600 text-white disabled:opacity-50"
            >
              Rebuild embeddings ({libraryStore.pending})
            </button>
          )}
          {libraryStore.embeddingRunning && (
            <>
              <button
                onClick={cancelIndexing}
                className="px-3 py-2 rounded bg-gray-600 text-white"
              >
                Cancel
              </button>
              <div className="text-sm text-gray-700 dark:text-gray-300">
                Indexing {libraryStore.progress.completed}/{libraryStore.progress.total}
              </div>
            </>
          )}
          <div className="ml-auto text-xs text-gray-600 dark:text-gray-400">
            Games: {libraryStore.counts.games} • Embeddings: {libraryStore.counts.embeddings}
          </div>
        </div>

        {libraryStore.embeddingRunning && (
          <Progress value={libraryStore.progress.completed} max={Math.max(1, libraryStore.progress.total)} label="Building embeddings…" />
        )}
      </div>

      <div className="text-xs text-gray-500">Note: Some images may fail to load due to source CORS; this does not affect functionality.</div>

      {/* Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {(libraryStore.importing || libraryStore.embeddingRunning) &&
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
        {!libraryStore.importing &&
          !libraryStore.embeddingRunning &&
          libraryStore.shown.map((g: Game) => (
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
})