import React, { useEffect } from 'react'
import { observer } from 'mobx-react-lite'
import { Alert, Box, Button, Checkbox, Fade, FormControlLabel, Paper, Slider, Stack, TextField, Typography } from '@mui/material'
import MuiChip from '@mui/material/Chip'
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded'
import CancelRoundedIcon from '@mui/icons-material/CancelRounded'
import FlashOnRoundedIcon from '@mui/icons-material/FlashOnRounded'
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded'
import ClearRoundedIcon from '@mui/icons-material/ClearRounded'
import { Link as RouterLink } from 'react-router-dom'
import { useToast } from '../state/toast'
import { Card } from '../components/Card'
import { ScoreBar } from '../components/ScoreBar'
import { Progress } from '../components/Progress'
import { useStores } from '../state/StoreProvider'

function escapeRegExp(str: string) {
  return str.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')
}

function highlight(text: string, query: string): React.ReactNode {
  const q = query.trim().toLowerCase()
  if (!q) return text
  const tokens = Array.from(new Set(q.split(/\s+/).filter(Boolean)))
  if (!tokens.length) return text
  const pattern = tokens.map(escapeRegExp).join('|')
  const splitRe = new RegExp(`(${pattern})`, 'i')
  const matchRe = new RegExp(`^(${pattern})$`, 'i')
  const parts = text.split(splitRe)
  return parts.map((part, index) =>
    matchRe.test(part)
      ? (
          <mark
            key={`h-${index}`}
            style={{
              backgroundColor: 'rgba(255, 214, 102, 0.35)',
              padding: '0 0.2em',
              borderRadius: 4,
            }}
          >
            {part}
          </mark>
        )
      : part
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

  const meta = queryStore.result?.meta
  const results = queryStore.result?.matches || []
  const noMatches = !!meta && results.length === 0
  const elapsedLabel = meta ? (meta.elapsedMs >= 1000 ? `${(meta.elapsedMs / 1000).toFixed(1)}s` : `${meta.elapsedMs}ms`) : null
  const history = queryStore.history
  type HistoryItem = typeof history[number]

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

  async function runWithAllEmbeddings() {
    if (!queryStore.useAll) {
      queryStore.setUseAll(true)
    }
    await onRun()
  }

  async function handleHistoryRun(entry: HistoryItem) {
    if (queryStore.running) return
    queryStore.applyHistory(entry)
    if (!entry.question.trim()) return
    await onRun()
  }

  return (
    <Stack spacing={3}>
      <Paper
        elevation={1}
        sx={{
          p: { xs: 2, md: 3 },
          display: 'flex',
          flexDirection: 'column',
          gap: { xs: 2, md: 2.5 },
          borderRadius: 3,
        }}
      >
        <TextField
          fullWidth
          label="What do you want to play?"
          placeholder="e.g. narrative-driven co-op adventures"
          value={queryStore.question}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => queryStore.setQuestion(event.target.value)}
        />

        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={2}
          alignItems={{ xs: 'flex-start', md: 'center' }}
        >
          <FormControlLabel
            control={
              <Checkbox
                checked={queryStore.useAll}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                  queryStore.setUseAll(event.target.checked)
                }
              />
            }
            label="Use all embeddings"
          />

          {!queryStore.useAll && (
            <Stack direction="row" spacing={2} alignItems="center" sx={{ flexGrow: 1 }}>
              <Typography variant="body2" color="text.secondary" sx={{ minWidth: 64 }}>
                K: {queryStore.K}
              </Typography>
              <Slider
                value={queryStore.K}
                onChange={(_, value) => queryStore.setK(Array.isArray(value) ? value[0]! : (value as number))}
                min={1}
                max={100}
                sx={{ flexGrow: 1 }}
              />
            </Stack>
          )}

          {!queryStore.running ? (
            <Button
              variant="contained"
              size="large"
              startIcon={<PlayArrowRoundedIcon />}
              onClick={onRun}
              disabled={!canRun}
              sx={{ alignSelf: { xs: 'stretch', md: 'center' }, borderRadius: '16px' }}
            >
              Run
            </Button>
          ) : (
            <Stack direction="row" spacing={1} alignItems="center">
              <Button
                variant="outlined"
                color="inherit"
                startIcon={<CancelRoundedIcon />}
                onClick={() => queryStore.cancel()}
              >
                Cancel
              </Button>
              <Typography variant="body2" color="text.secondary">
                Running…
              </Typography>
            </Stack>
          )}
        </Stack>

        <Typography variant="caption" color="text.secondary">
          {queryStore.useAll
            ? `We’ll use all ${libraryStore.counts.embeddings} embeddings.`
            : `We’ll use up to ${Math.min(queryStore.K, libraryStore.counts.embeddings)} candidates from your available embeddings.`}
        </Typography>

        {history.length > 0 && (
          <Stack spacing={0.75}>
            <Stack direction="row" spacing={0.5} alignItems="center">
              <HistoryRoundedIcon fontSize="small" color="action" />
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                Recent queries
              </Typography>
            </Stack>
            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
              {history.slice(0, 6).map(entry => (
                <MuiChip
                  key={`${entry.question}-${entry.timestamp}`}
                  size="small"
                  label={entry.question}
                  onClick={() => {
                    void handleHistoryRun(entry)
                  }}
                  onDelete={() => queryStore.removeHistoryEntry(entry.question)}
                  deleteIcon={<ClearRoundedIcon fontSize="small" />}
                  title={`${entry.question} • ${entry.useAll ? 'All embeddings' : `Top ${entry.k}`}`}
                  sx={{ maxWidth: { xs: '100%', sm: 240 } }}
                />
              ))}
            </Stack>
          </Stack>
        )}
      </Paper>

      {!settingsStore.apiKeyPresent && (
        <Alert
          severity="warning"
          action={
            <Button color="inherit" size="small" component={RouterLink} to="/settings">
              Open settings
            </Button>
          }
        >
          Set your OpenAI API key in Settings to compute embeddings and run queries.
        </Alert>
      )}

      {settingsStore.offline && <Alert severity="info">You are offline.</Alert>}

      {libraryStore.embeddingRunning && (
        <Progress value={libraryStore.progress.completed} max={Math.max(1, libraryStore.progress.total)} label="Building embeddings…" />
      )}

      {settingsStore.apiKeyPresent &&
        libraryStore.counts.games > 0 &&
        libraryStore.counts.embeddings === 0 &&
        !libraryStore.embeddingRunning && (
          <Alert
            severity="warning"
            icon={<FlashOnRoundedIcon fontSize="inherit" />}
            action={
              <Button color="inherit" size="small" onClick={indexNow} disabled={libraryStore.embeddingRunning}>
                Index now
              </Button>
            }
          >
            No embeddings yet. Build them now to unlock semantic search.
          </Alert>
        )}

      {meta && (
        <Fade in>
          <Paper
            variant="outlined"
            sx={{
              p: { xs: 1.5, md: 2 },
              borderRadius: 3,
              backgroundColor: theme => theme.palette.mode === 'light'
                ? 'rgba(249,250,255,0.6)'
                : 'rgba(19,23,33,0.6)',
            }}
          >
            <Stack spacing={1}>
              <Typography variant="body2" fontWeight={600} color="text.primary">
                {meta.mappedCount} {meta.mappedCount === 1 ? 'match' : 'matches'}
                {elapsedLabel && ` in ${elapsedLabel}`}
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <MuiChip
                  size="small"
                  label={meta.useAll ? 'Mode: all embeddings' : `Mode: top ${meta.kRequested}`}
                  color="primary"
                  variant="outlined"
                />
                <MuiChip
                  size="small"
                  label={`Used ${meta.kUsed}/${meta.embeddingsCount} embeddings`}
                  variant="outlined"
                />
                <MuiChip
                  size="small"
                  label={`Model matches ${meta.matchesTotal}`}
                  variant="outlined"
                />
                {meta.unmappedCount > 0 && (
                  <MuiChip
                    size="small"
                    label={`${meta.unmappedCount} unmatched filtered`}
                    color="warning"
                    variant="outlined"
                  />
                )}
                {elapsedLabel && (
                  <MuiChip size="small" label={`Elapsed ${elapsedLabel}`} variant="outlined" />
                )}
                <MuiChip
                  size="small"
                  label={`Reasoning: ${settingsStore.models.reasoningModel}`}
                  variant="outlined"
                />
                <MuiChip
                  size="small"
                  label={`Embedding: ${settingsStore.models.embeddingModel}`}
                  variant="outlined"
                />
              </Stack>
            </Stack>
          </Paper>
        </Fade>
      )}

      <Typography variant="caption" color="text.secondary">
        Note: Some images may fail to load due to source CORS; this does not affect results.
      </Typography>

      <Stack spacing={2}>
        {results.map((r: any) => (
          <Card
            key={r.game.id}
            title={r.game.title}
            imageUrl={r.game.imageUrl}
            platform={r.game.platform}
            storeUrl={r.game.storeUrl}
            tags={r.game.details?.genres || r.game.tags}
            description={r.game.details?.shortDescription}
            right={
              <Box sx={{ width: 140 }}>
                <ScoreBar value={r.score} />
              </Box>
            }
            footer={<Box sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{highlight(r.reason, queryStore.question)}</Box>}
          />
        ))}
      </Stack>

      {noMatches && (
        <Paper
          variant="outlined"
          sx={{
            p: { xs: 3, md: 4 },
            borderRadius: 3,
            textAlign: 'center',
            maxWidth: 520,
            mx: 'auto',
          }}
        >
          <Typography variant="h6" gutterBottom>
            No matches returned
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            The reasoning model didn’t pick any candidates this time. Try broadening your question or including more context.
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} justifyContent="center">
            {!queryStore.useAll && (
              <Button
                variant="contained"
                onClick={() => {
                  void runWithAllEmbeddings()
                }}
                disabled={!canRun}
              >
                Use all embeddings &amp; rerun
              </Button>
            )}
            <Button variant="outlined" onClick={() => queryStore.setQuestion('')}>
              Clear question
            </Button>
          </Stack>
        </Paper>
      )}
    </Stack>
  )
})
