import React from 'react'
import { CircularProgress } from '@mui/material'

type SpinnerSize = 'sm' | 'md' | 'lg'

const SIZE_MAP: Record<SpinnerSize, number> = {
  sm: 18,
  md: 28,
  lg: 40,
}

export function Spinner({ size = 'md' }: { size?: SpinnerSize }) {
  return <CircularProgress size={SIZE_MAP[size]} thickness={4} />
}
