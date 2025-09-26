import React from 'react'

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
  return (
    <label className={`inline-flex flex-col gap-1 ${className || ''}`}>
      {label && <span className="text-sm font-medium">{label}</span>}
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        disabled={disabled}
        className="appearance-none w-full border rounded px-3 py-2 bg-white text-gray-900 dark:bg-gray-800 dark:text-gray-100 dark:border-gray-600"
      >
        {options.map(o => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  )
}