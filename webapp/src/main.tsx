import React from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import './index.css'
import { router } from './router'
import { StoreProvider } from './ui/state/StoreProvider'
import { initFirebase } from './infrastructure/firebase/initFirebase'

// Apply persisted theme before render to avoid flash
try {
  const t = localStorage.getItem('theme')
  if (t === 'dark') document.documentElement.classList.add('dark')
  else document.documentElement.classList.remove('dark')
} catch {}

if (typeof window !== 'undefined') {
  initFirebase().catch(err => {
    if (import.meta.env.MODE !== 'production') {
      console.warn('Firebase initialization failed', err)
    }
  })
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <StoreProvider>
      <RouterProvider router={router} />
    </StoreProvider>
  </React.StrictMode>
)
