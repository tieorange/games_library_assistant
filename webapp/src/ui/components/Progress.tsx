import React from 'react'
import { Box, LinearProgress, Typography } from '@mui/material'

type Props = { value: number; max?: number; label?: string; className?: string }

export function Progress({ value, max = 100, label, className }: Props) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100))
  return (
    <Box className={className} sx={{ width: '100%' }}>
      {label && (
        <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5, display: 'block' }}>
          {label}
        </Typography>
      )}
      <LinearProgress variant="determinate" value={pct} sx={{ borderRadius: 999, height: 8 }} />
      <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
        {Math.round(pct)}%
      </Typography>
    </Box>
  )
}
