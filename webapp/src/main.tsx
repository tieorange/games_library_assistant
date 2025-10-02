import React from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import './index.css'
import { router } from './router'
import { StoreProvider } from './ui/state/StoreProvider'
import { initFirebase } from './infrastructure/firebase/initFirebase'
import { AppThemeProvider } from './ui/theme/ThemeProvider'

// Apply persisted or preferred theme before React mounts to avoid flash
try {
  if (typeof window !== 'undefined') {
    const stored = window.localStorage.getItem('theme')
    const mode = stored === 'dark' || stored === 'light' ? stored : 'dark'
    document.documentElement.classList.toggle('dark', mode === 'dark')
  }
} catch {}

if (typeof window !== 'undefined') {
  initFirebase().catch(err => {
    if (import.meta.env.MODE !== 'production') {
      console.warn('Firebase initialization failed', err)
    }
  })
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppThemeProvider>
      <StoreProvider>
        <RouterProvider router={router} />
      </StoreProvider>
    </AppThemeProvider>
  </React.StrictMode>
)
