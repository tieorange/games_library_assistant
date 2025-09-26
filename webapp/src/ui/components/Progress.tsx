import React from 'react'

type Props = { value: number; max?: number; label?: string; className?: string }

export function Progress({ value, max = 100, label, className }: Props) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100))
  return (
    <div className={`w-full ${className || ''}`}>
      {label && <div className="mb-1 text-xs text-gray-600 dark:text-gray-300">{label}</div>}
      <div className="h-2 w-full rounded bg-gray-200 dark:bg-gray-700 overflow-hidden">
        <div
          className="h-full bg-blue-600 dark:bg-blue-500 transition-[width] duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">{Math.round(pct)}%</div>
    </div>
  )
}