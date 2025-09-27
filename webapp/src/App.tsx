import React from 'react'
import { Outlet } from 'react-router-dom'
import { Box, Container } from '@mui/material'
import { Nav } from './ui/components/Nav'
import { ToastHost } from './ui/state/toast'
import { ErrorBoundary } from './ui/app/ErrorBoundary'

export default function App() {
  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', bgcolor: theme => theme.palette.background.default }}>
      <Nav />
      <Box component="main" sx={{ flex: 1, py: { xs: 3, md: 4 } }}>
        <Container maxWidth="lg">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </Container>
      </Box>
      <ToastHost />
    </Box>
  )
}
