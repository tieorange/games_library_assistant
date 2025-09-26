import React, { useEffect, useState } from 'react'
import { getSettings, saveSettings, testOpenAIKey } from '../../application/settings'
import { useToast } from '../state/toast'
import { EMBEDDING_MODELS, REASONING_MODELS } from '../../infrastructure/config/models'
import { gamesRepo } from '../../infrastructure/repositories/gamesRepo'
import { embeddingsRepo } from '../../infrastructure/repositories/embeddingsRepo'
import { ensureEmbeddingsForAll } from '../../application/embeddingIndex'
import { buildGameText } from '../../domain/text'
import { sha256Hex } from '../../infrastructure/vector/text'
import { normalizeApiKey, isValidApiKey } from '../../infrastructure/openai/client'

export function SettingsPage() {
  const toast = useToast()
  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [embeddingModel, setEmbeddingModel] = useState<string>(EMBEDDING_MODELS[0] as string)
  const [reasoningModel, setReasoningModel] = useState<string>(REASONING_MODELS[0] as string)
  const [pending, setPending] = useState(0)
  const [indexing, setIndexing] = useState(false)
  const [progress, setProgress] = useState({ embedded: 0, total: 0 })
  const [apiKeyError, setApiKeyError] = useState<string | null>(null)
  const [extracted, setExtracted] = useState(false)
  const [testing, setTesting] = useState(false)

  async function refreshSettingsAndPending() {
    const s = await getSettings()
    setApiKey(s.apiKey ?? '')
    setEmbeddingModel(s.embeddingModel)
    setReasoningModel(s.reasoningModel)

    const games = await gamesRepo.getAll()
    const map = new Map<string, string>()
    for (const g of games) {
      const text = buildGameText(g)
      const textHash = await sha256Hex(text)
      map.set(g.id, textHash)
    }
    const missing = await embeddingsRepo.findMissingOrStale(map, s.embeddingModel)
    setPending(missing.length)
  }

  useEffect(() => {
    refreshSettingsAndPending()
  }, [])

  async function onSave(e?: any) {
    e?.preventDefault?.()
    const normalized = normalizeApiKey(apiKey)
    if (normalized && !isValidApiKey(normalized)) {
      setApiKeyError('Invalid OpenAI API key.')
      return
    }
    setApiKeyError(null)
    await saveSettings({ apiKey: normalized || undefined, embeddingModel, reasoningModel })
    toast.push({ kind: 'success', text: 'Settings saved' })
    await refreshSettingsAndPending()
  }

  async function clearData() {
    await gamesRepo.clear()
    await embeddingsRepo.clear()
    setPending(0)
    toast.push({ kind: 'success', text: 'Cleared games and embeddings' })
  }

  async function buildEmbeddings() {
    setIndexing(true)
    setProgress({ embedded: 0, total: 0 })
    try {
      const res = await ensureEmbeddingsForAll((done, total) => setProgress({ embedded: done, total }))
      if (res.missingKey) {
        toast.push({ kind: 'error', text: 'Set your OpenAI API key in Settings to compute embeddings and run queries.' })
      } else if (res.invalidKey) {
        toast.push({ kind: 'error', text: 'Invalid OpenAI API key. Update it in Settings.' })
      } else {
        toast.push({ kind: 'success', text: `Indexed ${res.embedded}/${res.total} embeddings` })
      }
    } catch (e: any) {
      console.error(e)
      toast.push({ kind: 'error', text: e.message || 'Indexing failed' })
    } finally {
      setIndexing(false)
      refreshSettingsAndPending()
    }
  }

  async function testKey() {
    try {
      setTesting(true)
      const res = await testOpenAIKey()
      if (res.ok) toast.push({ kind: 'success', text: 'API key works' })
      else toast.push({ kind: 'error', text: res.message || 'API key test failed' })
    } finally {
      setTesting(false)
    }
  }

  return (
    <form onSubmit={onSave} className="max-w-xl flex flex-col gap-4">
      <div>
        <label className="block text-sm font-medium mb-1">OpenAI API Key</label>
        <div className="flex gap-2">
          <input
            type={showKey ? 'text' : 'password'}
            value={apiKey}
            onChange={(e: any) => {
              setExtracted(false)
              setApiKeyError(null)
              const raw = (e.target.value as string) || ''
              const normalized = normalizeApiKey(raw)
              if (raw && normalized !== raw.trim() && isValidApiKey(normalized)) {
                setExtracted(true)
                setApiKey(normalized)
              } else {
                setApiKey(raw)
              }
            }}
            className="w-full border rounded px-3 py-2"
            placeholder="sk-..."
            autoComplete="new-password"
          />
          <button type="button" onClick={() => setShowKey((s: boolean) => !s)} className="px-3 py-2 rounded border">
            {showKey ? 'Hide' : 'Show'}
          </button>
          <button type="button" onClick={testKey} disabled={testing} className="px-3 py-2 rounded border">
            {testing ? 'Testing…' : 'Test API key'}
          </button>
        </div>
        {!apiKey && <div className="text-xs text-red-600 mt-1">Required for embeddings and queries.</div>}
        {extracted && <div className="text-xs text-gray-600 mt-1">Extracted key from pasted content</div>}
        {apiKeyError && <div className="text-xs text-red-600 mt-1">{apiKeyError}</div>}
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

      {apiKey && pending > 0 && (
        <div className="flex items-center gap-2">
          <div className="text-sm text-yellow-700">No embeddings yet. Build them now?</div>
          <button onClick={buildEmbeddings} disabled={indexing} className="px-3 py-1 rounded bg-amber-600 text-white disabled:opacity-50">
            {indexing ? `Indexing ${progress.embedded}/${progress.total}` : 'Build embeddings'}
          </button>
        </div>
      )}

      <div className="flex gap-2">
        <button type="submit" className="px-4 py-2 rounded bg-blue-600 text-white">Save</button>
        <button type="button" onClick={clearData} className="px-4 py-2 rounded bg-red-600 text-white">Clear Data</button>
      </div>
      <div className="text-xs text-gray-600">Your key is stored locally in IndexedDB and used only from your browser.</div>
    </form>
  )
}