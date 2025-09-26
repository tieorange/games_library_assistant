import React from 'react'

type Props = { value: number; className?: string }

export function ScoreBar({ value, className }: Props) {
  const clamped = Math.max(0, Math.min(1, value || 0))
  const pct = Math.round(clamped * 100)
  // Color from red -> yellow -> green
  const hue = Math.round(120 * clamped) // 0=red,120=green
  return (
    <div className={`flex items-center gap-2 ${className || ''}`}>
      <div className="flex-1 h-2 rounded bg-gray-200 dark:bg-gray-700 overflow-hidden">
        <div
          className="h-full transition-[width] duration-300"
          style={{ width: `${pct}%`, backgroundColor: `hsl(${hue} 80% 45%)` }}
        />
      </div>
      <div className="w-10 text-right text-xs text-gray-700 dark:text-gray-300 tabular-nums">{pct}%</div>
    </div>
  )
}