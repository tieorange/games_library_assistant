import React from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import App from './App'
import { Spinner } from './ui/components/Spinner'

const LibraryPage = React.lazy(() => import('./ui/pages/LibraryPage').then(m => ({ default: m.LibraryPage })))
const QueryPage = React.lazy(() => import('./ui/pages/QueryPage').then(m => ({ default: m.QueryPage })))
const SettingsPage = React.lazy(() => import('./ui/pages/SettingsPage').then(m => ({ default: m.SettingsPage })))

export const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <Navigate to="/library" replace /> },
      {
        path: '/library',
        element: (
          <React.Suspense fallback={<Spinner />}>
            <LibraryPage />
          </React.Suspense>
        ),
      },
      {
        path: '/query',
        element: (
          <React.Suspense fallback={<Spinner />}>
            <QueryPage />
          </React.Suspense>
        ),
      },
      {
        path: '/settings',
        element: (
          <React.Suspense fallback={<Spinner />}>
            <SettingsPage />
          </React.Suspense>
        ),
      }
    ],
  },
])