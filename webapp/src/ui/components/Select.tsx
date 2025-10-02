import React, { useMemo } from 'react'
import { FormControl, InputLabel, MenuItem, Select as MuiSelect } from '@mui/material'

type Option = { label: string; value: string }
type Props = {
  label?: string
  labelId?: string
  value: string
  onChange: (value: string) => void
  options: Option[]
  className?: string
  disabled?: boolean
}

export function Select({ label, labelId, value, onChange, options, className, disabled }: Props) {
  const autoId = useMemo(() => 'select-label-' + Math.random().toString(36).slice(2), [])
  const effectiveLabelId = label ? (labelId ?? autoId) : undefined

  return (
    <FormControl size="small" className={className} disabled={disabled} sx={{ minWidth: 160 }}>
      {label && <InputLabel id={effectiveLabelId}>{label}</InputLabel>}
      <MuiSelect
        labelId={effectiveLabelId}
        label={label}
        value={value}
        onChange={event => onChange(event.target.value as string)}
      >
        {options.map(option => (
          <MenuItem key={option.value} value={option.value}>
            {option.label}
          </MenuItem>
        ))}
      </MuiSelect>
    </FormControl>
  )
}
