import React from 'react'
import { NavLink } from 'react-router-dom'

export function Nav() {
  const link = 'px-3 py-2 rounded hover:bg-gray-200'
  const active = 'bg-gray-200'
  return (
    <header className="border-b bg-white">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="font-semibold">Games Library Assistant</div>
        <nav className="flex gap-2">
          <NavLink to="/library" className={({isActive}: {isActive: boolean}) => isActive ? `${link} ${active}` : link}>Library</NavLink>
          <NavLink to="/query" className={({isActive}: {isActive: boolean}) => isActive ? `${link} ${active}` : link}>Query</NavLink>
          <NavLink to="/settings" className={({isActive}: {isActive: boolean}) => isActive ? `${link} ${active}` : link}>Settings</NavLink>
        </nav>
      </div>
    </header>
  )
}