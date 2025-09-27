import React, { useEffect, useState } from 'react'
import { observer } from 'mobx-react-lite'
import { useStores } from '../state/StoreProvider'
import { useToast } from '../state/toast'
import { EMBEDDING_MODELS, REASONING_MODELS } from '../../infrastructure/config/models'

export const SettingsPage = observer(function SettingsPageImpl() {
  const { settingsStore, libraryStore } = useStores()
  const toast = useToast()

  const [apiKeyInput, setApiKeyInput] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [embeddingModel, setEmbeddingModel] = useState(EMBEDDING_MODELS[0] as string)
  const [reasoningModel, setReasoningModel] = useState(REASONING_MODELS[0] as string)

  useEffect(() => {
    ;(async () => {
      await settingsStore.load()
      setEmbeddingModel(settingsStore.models.embeddingModel)
      setReasoningModel(settingsStore.models.reasoningModel)
      // Keep counts/pending up to date
      await libraryStore.refreshCounts()
      await libraryStore.recalcPending()
    })()
  }, [])

  async function onSaveModels(e?: any) {
    e?.preventDefault?.()
    const res = await settingsStore.setModels(embeddingModel, reasoningModel)
    if (res.ok) {
      toast.push({ kind: 'success', text: 'Models saved' })
      await libraryStore.recalcPending()
    } else {
      toast.push({ kind: 'error', text: res.message || 'Failed to save models' })
    }
  }

  async function onSaveKey(e?: any) {
    e?.preventDefault?.()
    if (!apiKeyInput.trim()) {
      toast.push({ kind: 'info', text: 'Enter a key to save, or use Clear Key' })
      return
    }
    const res = await settingsStore.saveKey(apiKeyInput)
    if (res.ok) {
      setApiKeyInput('')
      toast.push({ kind: 'success', text: 'API key saved' })
      await libraryStore.recalcPending()
    } else {
      toast.push({ kind: 'error', text: res.message || 'Failed to save API key' })
    }
  }

  async function onClearKey() {
    const res = await settingsStore.clearKey()
    if (res.ok) {
      toast.push({ kind: 'success', text: 'API key cleared' })
    } else {
      toast.push({ kind: 'error', text: res.message || 'Failed to clear key' })
    }
  }

  async function onTestKey() {
    const res = await settingsStore.testKey()
    if (res.ok) toast.push({ kind: 'success', text: 'API key works' })
    else toast.push({ kind: 'error', text: res.message || 'API key test failed' })
  }

  async function buildEmbeddings() {
    const p = await libraryStore.rebuildEmbeddings()
    if ((p as any)?.ok === false) {
      const err = p as any
      if (err.code === 'OFFLINE') {
        toast.push({ kind: 'info', text: 'You are offline. Connect to the internet to build embeddings.' })
      } else {
        toast.push({ kind: 'error', text: err.message || 'Indexing failed' })
      }
    } else {
      toast.push({ kind: 'info', text: 'Indexing started' })
    }
  }

  return (
    <form className="max-w-xl flex flex-col gap-4" onSubmit={e => e.preventDefault()}>
      <div>
        <label className="block text-sm font-medium mb-1">OpenAI API Key</label>
        <div className="flex gap-2">
          <input
            type={showKey ? 'text' : 'password'}
            value={apiKeyInput}
            onChange={(e: any) => setApiKeyInput(e.target.value)}
            className="w-full border rounded px-3 py-2"
            placeholder="sk-..."
            autoComplete="new-password"
          />
          <button type="button" onClick={() => setShowKey((s: boolean) => !s)} className="px-3 py-2 rounded border">
            {showKey ? 'Hide' : 'Show'}
          </button>
          <button type="button" onClick={onTestKey} disabled={settingsStore.isTesting} className="px-3 py-2 rounded border">
            {settingsStore.isTesting ? 'Testing…' : 'Test key'}
          </button>
        </div>
        {!settingsStore.apiKeyPresent && <div className="text-xs text-red-600 mt-1">Required for embeddings and queries.</div>}
        <div className="flex gap-2 mt-2">
          <button type="button" onClick={onSaveKey} className="px-4 py-2 rounded bg-blue-600 text-white">Save Key</button>
          <button type="button" onClick={onClearKey} className="px-4 py-2 rounded bg-gray-700 text-white">Clear Key</button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium mb-1">Embedding Model</label>
          <select
            value={embeddingModel}
            onChange={e => setEmbeddingModel(e.target.value)}
            className="w-full border rounded px-3 py-2"
          >
            {EMBEDDING_MODELS.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          <div className="text-xs text-gray-500 mt-1">Default is fine for most libraries.</div>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Reasoning Model</label>
          <select
            value={reasoningModel}
            onChange={e => setReasoningModel(e.target.value)}
            className="w-full border rounded px-3 py-2"
          >
            {REASONING_MODELS.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          <div className="text-xs text-gray-500 mt-1">Lower temperature and JSON mode are enforced.</div>
        </div>
      </div>

      <div className="flex gap-2">
        <button type="button" onClick={onSaveModels} className="px-4 py-2 rounded bg-blue-600 text-white">Save Models</button>
        <button type="button" onClick={() => libraryStore.clearData()} className="px-4 py-2 rounded bg-red-600 text-white">Clear Data</button>
      </div>

      {settingsStore.apiKeyPresent && libraryStore.pending > 0 && !libraryStore.embeddingRunning && (
        <div className="flex items-center gap-2">
          <div className="text-sm text-yellow-700">No embeddings yet or stale. Build them now?</div>
          <button onClick={buildEmbeddings} className="px-3 py-1 rounded bg-amber-600 text-white disabled:opacity-50">
            Build embeddings ({libraryStore.pending})
          </button>
        </div>
      )}
      {libraryStore.embeddingRunning && (
        <div className="text-sm text-gray-700 dark:text-gray-300">
          Indexing {libraryStore.progress.completed}/{libraryStore.progress.total}
          <button type="button" onClick={() => libraryStore.cancelEmbeddings()} className="ml-2 px-3 py-1 rounded bg-gray-600 text-white">Cancel</button>
        </div>
      )}

      <div className="text-xs text-gray-600">Your key is stored locally in IndexedDB and used only from your browser.</div>
      <div className="text-xs text-gray-600">Games: {libraryStore.counts.games} • Embeddings: {libraryStore.counts.embeddings}</div>
    </form>
  )
})