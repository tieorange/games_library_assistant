import React from 'react'
import { FormControl, InputLabel, MenuItem, Select as MuiSelect } from '@mui/material'

type Option = { label: string; value: string }
type Props = {
  label?: string
  value: string
  onChange: (value: string) => void
  options: Option[]
  className?: string
  disabled?: boolean
}

export function Select({ label, value, onChange, options, className, disabled }: Props) {
  const labelId = React.useId()

  return (
    <FormControl size="small" className={className} disabled={disabled} sx={{ minWidth: 160 }}>
      {label && <InputLabel id={labelId}>{label}</InputLabel>}
      <MuiSelect
        labelId={label ? labelId : undefined}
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
