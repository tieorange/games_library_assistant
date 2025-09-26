import React from 'react'
import { getSettings, saveSettings } from '../../application/settings'
import { useToast } from '../state/toast'
import { EMBEDDING_MODELS, REASONING_MODELS } from '../../infrastructure/config/models'
import { gamesRepo } from '../../infrastructure/repositories/gamesRepo'
import { embeddingsRepo } from '../../infrastructure/repositories/embeddingsRepo'

export function SettingsPage() {
  const toast = useToast()
  const [apiKey, setApiKey] = React.useState('')
  const [embeddingModel, setEmbeddingModel] = React.useState<string>(EMBEDDING_MODELS[0])
  const [reasoningModel, setReasoningModel] = React.useState<string>(REASONING_MODELS[0])

  React.useEffect(() => {
    (async () => {
      const s = await getSettings()
      setApiKey(s.apiKey ?? '')
      setEmbeddingModel(s.embeddingModel)
      setReasoningModel(s.reasoningModel)
    })()
  }, [])

  async function onSave() {
    await saveSettings({ apiKey: apiKey.trim() || undefined, embeddingModel, reasoningModel })
    toast.push({ kind: 'success', text: 'Settings saved' })
  }

  async function clearData() {
    await gamesRepo.clear()
    await embeddingsRepo.clear()
    toast.push({ kind: 'success', text: 'Cleared games and embeddings' })
  }

  return (
    <div className="max-w-xl flex flex-col gap-4">
      <div>
        <label className="block text-sm font-medium mb-1">OpenAI API Key</label>
        <input
          type="password"
          value={apiKey}
          onChange={e => setApiKey(e.target.value)}
          className="w-full border rounded px-3 py-2"
          placeholder="sk-..."
        />
        {!apiKey && <div className="text-xs text-red-600 mt-1">Required for embeddings and queries.</div>}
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
        </div>
      </div>
      <div className="flex gap-2">
        <button onClick={onSave} className="px-4 py-2 rounded bg-blue-600 text-white">Save</button>
        <button onClick={clearData} className="px-4 py-2 rounded bg-red-600 text-white">Clear Data</button>
      </div>
      <div className="text-xs text-gray-600">Your key is stored locally in IndexedDB and used only from your browser.</div>
    </div>
  )
}