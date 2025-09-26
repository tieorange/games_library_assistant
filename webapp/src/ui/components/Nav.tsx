import React from 'react'
import { NavLink } from 'react-router-dom'
import { useLiveCounts } from '../hooks/useLiveCounts'
import { KeyPill } from './KeyPill'
import { ThemeToggle } from './ThemeToggle'

export function Nav() {
  const counts = useLiveCounts()
  const base =
    'px-3 py-2 rounded-md transition-colors hover:bg-gray-200 dark:hover:bg-gray-700'
  const active = 'bg-gray-200 dark:bg-gray-700'

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    isActive ? `${base} ${active}` : base

  return (
    <header className="sticky top-0 z-40 border-b bg-white/80 dark:bg-gray-900/80 backdrop-blur">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
        <div className="font-semibold truncate">Games Library Assistant</div>
        <nav className="flex items-center gap-2 text-sm">
          <NavLink to="/library" className={linkClass}>
            <span className="inline-flex items-center gap-1">
              Library
              <span className="ml-1 rounded-full bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-2 py-0.5 text-xs">
                {counts.games}
              </span>
            </span>
          </NavLink>
          <NavLink to="/query" className={linkClass}>
            <span className="inline-flex items-center gap-1">
              Query
              <span className="ml-1 rounded-full bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-2 py-0.5 text-xs">
                {counts.embeddings}
              </span>
            </span>
          </NavLink>
          <NavLink to="/settings" className={linkClass}>Settings</NavLink>
        </nav>
        <div className="flex items-center gap-2">
          <KeyPill />
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}