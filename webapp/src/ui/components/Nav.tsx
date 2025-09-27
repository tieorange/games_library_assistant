import React from 'react'
import { NavLink } from 'react-router-dom'
import { observer } from 'mobx-react-lite'
import { useLiveCounts } from '../hooks/useLiveCounts'
import { KeyPill } from './KeyPill'
import { ThemeToggle } from './ThemeToggle'
import { useStores } from '../state/StoreProvider'
import { useToast } from '../state/toast'
import { Spinner } from './Spinner'

export const Nav = observer(function NavImpl() {
  const counts = useLiveCounts()
  const { authStore } = useStores()
  const toast = useToast()
  const base =
    'px-3 py-2 rounded-md transition-colors hover:bg-gray-200 dark:hover:bg-gray-700'
  const active = 'bg-gray-200 dark:bg-gray-700'

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    isActive ? `${base} ${active}` : base

  async function handleSignIn() {
    const res = await authStore.signInWithGoogle()
    if (!res.ok) {
      toast.push({ kind: 'error', text: res.message || 'Sign-in failed' })
    }
  }

  async function handleSignOut() {
    const res = await authStore.signOut()
    if (!res.ok) {
      toast.push({ kind: 'error', text: res.message || 'Sign-out failed' })
    }
  }

  const displayName = authStore.user?.displayName || authStore.user?.email || 'Signed in'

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
          {authStore.loading ? (
            <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
              <div className="scale-75 origin-center">
                <Spinner />
              </div>
              <span>Checking session…</span>
            </div>
          ) : authStore.user ? (
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex flex-col text-right leading-tight">
                <span className="text-xs text-gray-500 dark:text-gray-400">{authStore.syncing ? 'Syncing…' : 'Signed in'}</span>
                <span className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate max-w-[140px]">{displayName}</span>
              </div>
              <button
                onClick={handleSignOut}
                className="px-3 py-1 rounded bg-gray-200 dark:bg-gray-700 text-xs font-medium"
              >
                Sign out
              </button>
            </div>
          ) : (
            <button
              onClick={handleSignIn}
              className="px-3 py-1 rounded bg-blue-600 text-white text-xs font-medium"
            >
              Sign in with Google
            </button>
          )}
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
})
