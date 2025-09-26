import { createBrowserRouter, Navigate } from 'react-router-dom'
import App from './App'
import { LibraryPage } from './ui/pages/LibraryPage'
import { QueryPage } from './ui/pages/QueryPage'
import { SettingsPage } from './ui/pages/SettingsPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <Navigate to="/library" replace /> },
      { path: '/library', element: <LibraryPage /> },
      { path: '/query', element: <QueryPage /> },
      { path: '/settings', element: <SettingsPage /> }
    ],
  },
])