import React, { useEffect, useMemo, useState } from 'react'
import { observer } from 'mobx-react-lite'
import {
  Alert,
  Box,
  Button,
  Divider,
  FormControl,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { SelectChangeEvent } from '@mui/material/Select'
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded'
import VisibilityOffRoundedIcon from '@mui/icons-material/VisibilityOffRounded'
import KeyRoundedIcon from '@mui/icons-material/KeyRounded'
import AutoFixHighRoundedIcon from '@mui/icons-material/AutoFixHighRounded'
import DeleteSweepRoundedIcon from '@mui/icons-material/DeleteSweepRounded'
import CloudSyncRoundedIcon from '@mui/icons-material/CloudSyncRounded'
import { useStores } from '../state/StoreProvider'
import { useToast } from '../state/toast'
import { EMBEDDING_MODELS, REASONING_MODELS } from '../../infrastructure/config/models'

export const SettingsPage = observer(function SettingsPageImpl() {
  const { settingsStore, libraryStore } = useStores()
  const toast = useToast()

  const [apiKeyInput, setApiKeyInput] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [embeddingModel, setEmbeddingModel] = useState<string>(settingsStore.models.embeddingModel)
  const [reasoningModel, setReasoningModel] = useState<string>(settingsStore.models.reasoningModel)

  const lastTestLabel = useMemo(() => {
    if (!settingsStore.lastTest) return null
    const date = new Date(settingsStore.lastTest.timestamp)
    const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    if (settingsStore.lastTest.ok) return `Last test passed at ${time}`
    return `Last test failed at ${time}${settingsStore.lastTest.message ? ` – ${settingsStore.lastTest.message}` : ''}`
  }, [settingsStore.lastTest])

  useEffect(() => {
    setEmbeddingModel(settingsStore.models.embeddingModel)
    setReasoningModel(settingsStore.models.reasoningModel)
  }, [settingsStore.models.embeddingModel, settingsStore.models.reasoningModel])

  useEffect(() => {
    libraryStore.refreshCounts()
    libraryStore.recalcPending()
  }, [])

  async function onSaveModels() {
    const res = await settingsStore.setModels(embeddingModel, reasoningModel)
    if (res.ok) {
      toast.push({ kind: 'success', text: 'Models saved' })
      await libraryStore.recalcPending()
    } else {
      toast.push({ kind: 'error', text: res.message || 'Failed to save models' })
    }
  }

  async function onSaveKey() {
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

  async function onClearData() {
    await libraryStore.clearData()
    toast.push({ kind: 'success', text: 'Local games and embeddings cleared' })
  }

  return (
    <Stack spacing={3} maxWidth={640} component="section">
      {!settingsStore.apiKeyPresent && (
        <Alert severity="warning" icon={<KeyRoundedIcon fontSize="inherit" />}>
          Add your OpenAI API key to compute embeddings and run queries.
        </Alert>
      )}

      <Paper elevation={1} sx={{ p: { xs: 2.5, md: 3 }, borderRadius: 3, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <Stack spacing={1.5}>
          <Typography variant="h6" fontWeight={700}>
            OpenAI API Key
          </Typography>
          <TextField
            type={showKey ? 'text' : 'password'}
            value={apiKeyInput}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => setApiKeyInput(event.target.value)}
            placeholder="sk-..."
            label="New API key"
            autoComplete="new-password"
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton onClick={() => setShowKey((prev: boolean) => !prev)} edge="end">
                    {showKey ? <VisibilityOffRoundedIcon /> : <VisibilityRoundedIcon />}
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />
          <Stack direction="row" spacing={1.5} flexWrap="wrap">
            <Button variant="contained" onClick={onSaveKey} startIcon={<KeyRoundedIcon />}>
              Save key
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              onClick={onTestKey}
              startIcon={<AutoFixHighRoundedIcon />}
              disabled={settingsStore.isTesting}
            >
              {settingsStore.isTesting ? 'Testing…' : 'Test key'}
            </Button>
            <Button variant="outlined" color="error" onClick={onClearKey} startIcon={<DeleteSweepRoundedIcon />}>
              Clear key
            </Button>
          </Stack>
          {settingsStore.keyPreview && (
            <Typography variant="caption" color="success.main">
              Saved locally as {settingsStore.keyPreview}
            </Typography>
          )}
          {lastTestLabel && (
            <Typography variant="caption" color={settingsStore.lastTest?.ok ? 'success.main' : 'warning.main'}>
              {lastTestLabel}
            </Typography>
          )}
        </Stack>

        <Divider flexItem sx={{ my: 1.5 }} />

        <Stack spacing={2}>
          <Typography variant="h6" fontWeight={700}>
            Models
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <FormControl fullWidth size="small">
              <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5 }}>
                Embedding model
              </Typography>
              <Select value={embeddingModel} onChange={(event: SelectChangeEvent) => setEmbeddingModel(event.target.value)}>
                {EMBEDDING_MODELS.map(model => (
                  <MenuItem key={model} value={model}>
                    {model}
                  </MenuItem>
                ))}
              </Select>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
                Default works well for most libraries.
              </Typography>
            </FormControl>
            <FormControl fullWidth size="small">
              <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5 }}>
                Reasoning model
              </Typography>
              <Select value={reasoningModel} onChange={(event: SelectChangeEvent) => setReasoningModel(event.target.value)}>
                {REASONING_MODELS.map(model => (
                  <MenuItem key={model} value={model}>
                    {model}
                  </MenuItem>
                ))}
              </Select>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
                JSON mode and grounding prompts are handled automatically.
              </Typography>
            </FormControl>
          </Stack>
          <Stack direction="row" spacing={1.5} flexWrap="wrap">
            <Button variant="contained" onClick={onSaveModels} startIcon={<CloudSyncRoundedIcon />}>
              Save models
            </Button>
            <Button variant="outlined" color="error" onClick={onClearData} startIcon={<DeleteSweepRoundedIcon />}>
              Clear local data
            </Button>
          </Stack>
        </Stack>

        {settingsStore.apiKeyPresent && libraryStore.pending > 0 && !libraryStore.embeddingRunning && (
          <Alert
            severity="info"
            action={
              <Button color="inherit" size="small" onClick={buildEmbeddings}>
                Build embeddings ({libraryStore.pending})
              </Button>
            }
          >
            Some games need embeddings. Build them now to keep search sharp.
          </Alert>
        )}

        {libraryStore.embeddingRunning && (
          <Alert
            severity="info"
            action={
              <Button color="inherit" size="small" onClick={() => libraryStore.cancelEmbeddings()}>
                Cancel
              </Button>
            }
          >
            Indexing {libraryStore.progress.completed}/{libraryStore.progress.total}
          </Alert>
        )}

        <Typography variant="caption" color="text.secondary">
          Your key stays in IndexedDB and is never uploaded. Games: {libraryStore.counts.games} • Embeddings: {libraryStore.counts.embeddings}
        </Typography>
      </Paper>
    </Stack>
  )
})
