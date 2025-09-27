import React from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { useLocation } from 'react-router'
import { observer } from 'mobx-react-lite'
import {
  AppBar,
  Badge,
  Box,
  Button,
  Fade,
  Stack,
  Toolbar,
  Typography,
  useTheme,
} from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useLiveCounts } from '../hooks/useLiveCounts'
import { KeyPill } from './KeyPill'
import { ThemeToggle } from './ThemeToggle'
import { useStores } from '../state/StoreProvider'
import { useToast } from '../state/toast'
import { Spinner } from './Spinner'

const NAV_ITEMS = [
  { label: 'Library', to: '/library', showBadge: true },
  { label: 'Query', to: '/query', showBadge: true },
  { label: 'Settings', to: '/settings', showBadge: false },
]

export const Nav = observer(function NavImpl() {
  const counts = useLiveCounts()
  const { authStore } = useStores()
  const toast = useToast()
  const location = useLocation()
  const theme = useTheme()

  const handleSignIn = async () => {
    const res = await authStore.signInWithGoogle()
    if (!res.ok) {
      toast.push({ kind: 'error', text: res.message || 'Sign-in failed' })
    }
  }

  const handleSignOut = async () => {
    const res = await authStore.signOut()
    if (!res.ok) {
      toast.push({ kind: 'error', text: res.message || 'Sign-out failed' })
    }
  }

  const displayName = authStore.user?.displayName || authStore.user?.email || 'Signed in'

  const getCount = (label: string) => {
    if (label === 'Library') return counts.games
    if (label === 'Query') return counts.embeddings
    return undefined
  }

  const isActive = (path: string) => {
    if (path === '/library') return location.pathname.startsWith('/library') || location.pathname === '/'
    if (path === '/query') return location.pathname.startsWith('/query')
    if (path === '/settings') return location.pathname.startsWith('/settings')
    return false
  }

  return (
    <AppBar
      position="sticky"
      color="transparent"
      sx={{
        borderBottom: `1px solid ${alpha(theme.palette.divider, 0.6)}`,
        backgroundColor: alpha(theme.palette.background.paper, theme.palette.mode === 'light' ? 0.92 : 0.88),
      }}
    >
      <Toolbar sx={{ maxWidth: '1100px', width: '100%', mx: 'auto', py: 1, gap: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 700, flexShrink: 0 }} noWrap>
          Games Library Assistant
        </Typography>

        <Stack direction="row" spacing={1} alignItems="center" sx={{ flexGrow: 1 }} justifyContent="center">
          {NAV_ITEMS.map(item => {
            const active = isActive(item.to)
            const count = item.showBadge ? getCount(item.label) : undefined
            return (
              <Button
                key={item.to}
                component={RouterLink}
                to={item.to}
                color={active ? 'primary' : 'inherit'}
                variant={active ? 'contained' : 'text'}
                disableElevation
                sx={{
                  borderRadius: '999px',
                  px: 2.5,
                  py: 0.9,
                  fontWeight: 600,
                  color: active ? undefined : 'text.secondary',
                  backgroundColor: active
                    ? alpha(theme.palette.primary.main, theme.palette.mode === 'light' ? 0.16 : 0.24)
                    : 'transparent',
                  backdropFilter: active ? 'blur(6px)' : 'none',
                  boxShadow: active ? theme.shadows[3] : 'none',
                  transition: 'transform 180ms ease, box-shadow 180ms ease, background-color 180ms ease',
                  '&:hover': {
                    transform: 'translateY(-1px)',
                    backgroundColor: active
                      ? alpha(theme.palette.primary.main, 0.24)
                      : alpha(theme.palette.text.primary, 0.08),
                  },
                }}
              >
                {typeof count === 'number' ? (
                  <Badge
                    color="secondary"
                    badgeContent={count}
                    max={9999}
                    showZero
                    sx={{
                      '& .MuiBadge-badge': {
                        fontSize: '0.65rem',
                        minWidth: 18,
                        height: 18,
                        px: 0.5,
                      },
                    }}
                  >
                    <Box component="span" sx={{ px: 0.5 }}>
                      {item.label}
                    </Box>
                  </Badge>
                ) : (
                  item.label
                )}
              </Button>
            )
          })}
        </Stack>

        <Stack direction="row" spacing={1.5} alignItems="center">
          <KeyPill />
          {authStore.loading ? (
            <Stack direction="row" spacing={1} alignItems="center" sx={{ color: 'text.secondary' }}>
              <Spinner size="sm" />
              <Typography variant="caption">Checking session…</Typography>
            </Stack>
          ) : authStore.user ? (
            <Fade in>
              <Stack direction="row" spacing={1.2} alignItems="center">
                <Stack sx={{ display: { xs: 'none', sm: 'flex' }, textAlign: 'right' }}>
                  <Typography variant="caption" color="text.secondary">
                    {authStore.syncing ? 'Syncing…' : 'Signed in'}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600, maxWidth: 160 }} noWrap>
                    {displayName}
                  </Typography>
                </Stack>
                <Button variant="outlined" size="small" onClick={handleSignOut}>
                  Sign out
                </Button>
              </Stack>
            </Fade>
          ) : (
            <Fade in>
              <Button variant="contained" size="small" color="primary" onClick={handleSignIn}>
                Sign in with Google
              </Button>
            </Fade>
          )}
          <ThemeToggle />
        </Stack>
      </Toolbar>
    </AppBar>
  )
})
