import React from 'react'
import { observer } from 'mobx-react-lite'
import { Box, Button, Fade, Grid, IconButton, InputAdornment, Paper, Stack, TextField, Typography } from '@mui/material'
import { FileDrop } from '../components/FileDrop'
import { useToast } from '../state/toast'
import { Chip } from '../components/Chip'
import { Select } from '../components/Select'
import { Card } from '../components/Card'
import { Progress } from '../components/Progress'
import { Skeleton } from '../components/Skeleton'
import type { Game } from '../../domain/types'
import { useStores } from '../state/StoreProvider'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import ClearRoundedIcon from '@mui/icons-material/ClearRounded'

type SortKey = 'title' | 'lastPlayed_desc' | 'purchased_desc'

export const LibraryPage = observer(function LibraryPageImpl() {
  const toast = useToast()
  const { libraryStore } = useStores()
  const totalGames = libraryStore.list.length
  const shownGames = libraryStore.shown.length
  const hasActiveFilters =
    libraryStore.filters.platform !== 'All' ||
    libraryStore.filters.psPlus ||
    libraryStore.searchTerm.trim().length > 0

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

  function resetFilters() {
    libraryStore.resetFilters()
  }

  return (
    <Stack spacing={3}>
      <Paper
        elevation={1}
        sx={{ p: { xs: 2.5, md: 3 }, borderRadius: 3, display: 'flex', flexDirection: 'column', gap: 2 }}
      >
        <Stack direction="row" flexWrap="wrap" gap={1.5} alignItems="center">
          <Chip label="All" active={libraryStore.filters.platform === 'All'} onClick={() => libraryStore.setFilters({ platform: 'All' })} />
          <Chip label="PS5" active={libraryStore.filters.platform === 'PS5'} onClick={() => libraryStore.setFilters({ platform: 'PS5' })} />
          <Chip label="PS4" active={libraryStore.filters.platform === 'PS4'} onClick={() => libraryStore.setFilters({ platform: 'PS4' })} />
          <Chip label="PS Plus" active={libraryStore.filters.psPlus} onClick={() => libraryStore.setFilters({ psPlus: !libraryStore.filters.psPlus })} />
          <Box sx={{ flexGrow: 1 }} />
          <TextField
            value={libraryStore.searchTerm}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => libraryStore.setSearch(event.target.value)}
            placeholder="Search title, tags, genres…"
            size="small"
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon fontSize="small" />
                </InputAdornment>
              ),
              endAdornment: libraryStore.searchTerm ? (
                <InputAdornment position="end">
                  <IconButton size="small" aria-label="Clear search" onClick={() => libraryStore.setSearch('')}>
                    <ClearRoundedIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : undefined,
            }}
            sx={{ width: { xs: '100%', sm: 220, md: 260 } }}
          />
          <Select
            label="Sort"
            value={libraryStore.sort}
            onChange={value => libraryStore.setSort(value as SortKey)}
            options={[
              { label: 'Title A–Z', value: 'title' },
              { label: 'Last Played (desc)', value: 'lastPlayed_desc' },
              { label: 'Purchased (desc)', value: 'purchased_desc' },
            ]}
          />
        </Stack>

        <Stack direction="row" flexWrap="wrap" spacing={2} alignItems="center">
          <Box sx={{ flexGrow: 1, minWidth: { xs: '100%', md: 320 } }}>
            <FileDrop onFile={handleFile} />
          </Box>

          <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
            {libraryStore.pending > 0 && !libraryStore.embeddingRunning && (
              <Button variant="contained" color="warning" onClick={rebuildEmbeddings} sx={{ borderRadius: 2 }}>
                Rebuild embeddings ({libraryStore.pending})
              </Button>
            )}
            {libraryStore.embeddingRunning && (
              <Stack direction="row" spacing={1} alignItems="center">
                <Button variant="outlined" color="inherit" onClick={cancelIndexing} sx={{ borderRadius: 2 }}>
                  Cancel
                </Button>
                <Typography variant="body2" color="text.secondary">
                  Indexing {libraryStore.progress.completed}/{libraryStore.progress.total}
                </Typography>
              </Stack>
            )}
            <Typography variant="caption" color="text.secondary">
              Games: {libraryStore.counts.games} • Embeddings: {libraryStore.counts.embeddings}
            </Typography>
          </Stack>
        </Stack>

        {libraryStore.embeddingRunning && (
          <Progress value={libraryStore.progress.completed} max={Math.max(1, libraryStore.progress.total)} label="Building embeddings…" />
        )}
      </Paper>

      <Typography variant="caption" color="text.secondary">
        Note: Some images may fail to load due to source CORS; this does not affect functionality.
      </Typography>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'flex-start', sm: 'center' }}>
        <Typography variant="body2" color="text.secondary">
          Showing {shownGames} of {totalGames} games
        </Typography>
        {hasActiveFilters && (
          <Button variant="text" size="small" onClick={resetFilters} startIcon={<ClearRoundedIcon />}>
            Clear filters
          </Button>
        )}
      </Stack>

      <Grid container spacing={2.5}>
        {(libraryStore.importing || libraryStore.embeddingRunning) &&
          Array.from({ length: 6 }).map((_, index) => (
            <Grid key={`sk-${index}`} item xs={12} sm={6} lg={4}>
              <Paper
                variant="outlined"
                sx={{ p: 2, borderRadius: 3, backgroundColor: theme => theme.palette.background.paper }}
              >
                <Stack direction="row" spacing={2}>
                  <Skeleton width={92} height={92} />
                  <Stack spacing={1} sx={{ flex: 1 }}>
                    <Skeleton height={18} width="70%" />
                    <Skeleton height={14} width="50%" />
                    <Skeleton height={14} width="40%" />
                  </Stack>
                </Stack>
              </Paper>
            </Grid>
          ))}

        {!libraryStore.importing &&
          !libraryStore.embeddingRunning &&
          libraryStore.shown.map((g: Game) => (
            <Grid key={g.id} item xs={12} sm={6} lg={4}>
              <Fade in>
                <Card
                  title={g.title}
                  imageUrl={g.imageUrl}
                  platform={g.platform}
                  storeUrl={g.storeUrl}
                  tags={g.details?.genres || g.tags}
                  footer={
                    <Typography variant="caption" color="text.secondary">
                      {g.librarySource} · {g.mediaType}
                      {g.psPlus ? ' · PS Plus' : ''}
                    </Typography>
                  }
                />
              </Fade>
            </Grid>
          ))}
      </Grid>

      {!libraryStore.importing &&
        !libraryStore.embeddingRunning &&
        shownGames === 0 && (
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
              No games match your filters
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Try adjusting the platform, PS Plus filter, or search term. You can also clear all filters below.
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} justifyContent="center">
              <Button variant="contained" onClick={resetFilters} startIcon={<ClearRoundedIcon />}>
                Clear filters
              </Button>
              <Button variant="outlined" onClick={() => libraryStore.setSearch('')}>
                Reset search
              </Button>
            </Stack>
          </Paper>
        )}
    </Stack>
  )
})
