import React, { useEffect, useMemo, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { Chip, Tooltip } from '@mui/material'
import VpnKeyRoundedIcon from '@mui/icons-material/VpnKeyRounded'
import KeyOffRoundedIcon from '@mui/icons-material/KeyOffRounded'
import CloudOffRoundedIcon from '@mui/icons-material/CloudOffRounded'
import { getSettings } from '../../application/settings'

export function KeyPill() {
  const [hasKey, setHasKey] = useState<boolean | null>(null)
  const [online, setOnline] = useState<boolean>(typeof navigator === 'undefined' ? true : navigator.onLine)

  useEffect(() => {
    let mounted = true
    ;(async () => {
      const s = await getSettings()
      if (mounted) setHasKey(!!s.apiKey)
    })()
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    function onOnline() { setOnline(true) }
    function onOffline() { setOnline(false) }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', onOnline)
      window.addEventListener('offline', onOffline)
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline)
        window.removeEventListener('offline', onOffline)
      }
    }
  }, [])

  const { label, color, icon, tooltip } = useMemo(() => {
    if (hasKey === null) {
      return {
        label: 'Checking…',
        color: 'default' as const,
        icon: online ? <VpnKeyRoundedIcon fontSize="small" /> : <CloudOffRoundedIcon fontSize="small" />,
        tooltip: online ? 'Checking saved API key…' : 'You are offline',
      }
    }
    if (!hasKey) {
      return {
        label: 'No key',
        color: 'error' as const,
        icon: <KeyOffRoundedIcon fontSize="small" />,
        tooltip: online ? 'No API key saved. Click to open settings.' : 'Offline - connect to manage key.',
      }
    }
    return {
      label: online ? 'Key set' : 'Offline',
      color: online ? ('success' as const) : ('warning' as const),
      icon: online ? <VpnKeyRoundedIcon fontSize="small" /> : <CloudOffRoundedIcon fontSize="small" />,
      tooltip: online ? 'OpenAI key saved. Click to view settings.' : 'Offline - sync when back online.',
    }
  }, [hasKey, online])

  return (
    <Tooltip title={tooltip} arrow>
      <Chip
        component={RouterLink}
        to="/settings"
        color={color}
        icon={icon}
        label={label}
        clickable
        variant={color === 'default' ? 'outlined' : 'filled'}
        sx={{ fontWeight: 600 }}
      />
    </Tooltip>
  )
}
