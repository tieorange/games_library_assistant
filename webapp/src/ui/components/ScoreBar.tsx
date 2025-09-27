import React from 'react'
import { Box, LinearProgress, Typography } from '@mui/material'

type Props = { value: number; className?: string }

export function ScoreBar({ value, className }: Props) {
  const clamped = Math.max(0, Math.min(1, value || 0))
  const pct = Math.round(clamped * 100)

  return (
    <Box className={className} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <LinearProgress
        variant="determinate"
        value={pct}
        sx={{
          flex: 1,
          height: 8,
          borderRadius: 999,
          '& .MuiLinearProgress-bar': {
            borderRadius: 999,
            backgroundImage: 'linear-gradient(90deg, #ff6b6b, #ffd166, #06d6a0)',
          },
        }}
      />
      <Typography variant="caption" color="text.secondary" sx={{ width: 36, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
        {pct}%
      </Typography>
    </Box>
  )
}
