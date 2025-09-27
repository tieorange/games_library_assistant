import React from 'react'
import { Outlet } from 'react-router-dom'
import { Nav } from './ui/components/Nav'
import { ToastHost } from './ui/state/toast'
import { ErrorBoundary } from './ui/app/ErrorBoundary'

export default function App() {
  return (
    <div className="min-h-screen flex flex-col">
      <Nav />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-4">
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>
      <ToastHost />
    </div>
  )
}