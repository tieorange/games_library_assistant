import React from 'react'

type Props = { label: string; active?: boolean; onClick?: () => void; icon?: React.ReactNode; className?: string }

export function Chip({ label, active, onClick, icon, className }: Props) {
  const base = 'inline-flex items-center gap-1 px-3 py-1 rounded-full border text-sm select-none transition-colors cursor-pointer'
  const styles = active
    ? 'bg-blue-600 text-white border-blue-600'
    : 'bg-white text-gray-800 border-gray-300 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-100 dark:border-gray-600 dark:hover:bg-gray-700'
  return (
    <button type="button" onClick={onClick} className={`${base} ${styles} ${className || ''}`}>
      {icon && <span className="shrink-0">{icon}</span>}
      <span className="truncate">{label}</span>
    </button>
  )
}