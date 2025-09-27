import React from 'react'
import { Chip as MuiChip } from '@mui/material'

type Props = {
  label: string
  active?: boolean
  onClick?: () => void
  icon?: React.ReactNode
  className?: string
}

export function Chip({ label, active, onClick, icon, className }: Props) {
  return (
    <MuiChip
      className={className}
      clickable={!!onClick}
      onClick={onClick}
      variant={active ? 'filled' : 'outlined'}
      color={active ? 'primary' : 'default'}
      icon={icon as any}
      label={label}
      sx={{ fontWeight: 600, '& .MuiChip-label': { px: 1.5 } }}
    />
  )
}
