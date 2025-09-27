import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { CssBaseline, ThemeProvider, createTheme, responsiveFontSizes, PaletteMode } from '@mui/material'
import { deepmerge } from '@mui/utils'

const STORAGE_KEY = 'theme'

export type ColorModeContextValue = {
  mode: PaletteMode
  setMode: (mode: PaletteMode) => void
  toggleMode: () => void
}

const ColorModeContext = createContext<ColorModeContextValue | undefined>(undefined)

function getStoredMode(): PaletteMode | null {
  if (typeof window === 'undefined') return null
  const stored = window.localStorage.getItem(STORAGE_KEY)
  return stored === 'dark' || stored === 'light' ? stored : null
}

function applyDocumentMode(mode: PaletteMode) {
  if (typeof document === 'undefined') return
  document.documentElement.classList.toggle('dark', mode === 'dark')
}

function buildTheme(mode: PaletteMode) {
  const base = createTheme({
    palette: {
      mode,
      ...(mode === 'light'
        ? {
            primary: { main: '#5465ff' },
            secondary: { main: '#ff8a65' },
            background: { default: '#f7f8fb', paper: '#ffffff' },
          }
        : {
            primary: { main: '#8ab4f8' },
            secondary: { main: '#ffb74d' },
            background: { default: '#0f1119', paper: '#171b27' },
          }),
    },
    typography: {
      fontFamily: "'Inter', 'Roboto', 'Helvetica Neue', 'Arial', sans-serif",
      fontWeightMedium: 600,
      button: { textTransform: 'none', fontWeight: 600 },
      h6: { fontWeight: 700 },
    },
    shape: { borderRadius: 14 },
    components: {
      MuiAppBar: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: {
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            transition: 'background-color 200ms ease',
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            transition: 'transform 220ms ease, box-shadow 220ms ease',
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 999,
          },
        },
      },
    },
  })

  const animated = {
    components: {
      MuiPaper: {
        styleOverrides: {
          root: {
            '&:hover': {
              transform: 'translateY(-2px)',
            },
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            transition: 'transform 220ms ease, box-shadow 220ms ease',
            '&:hover': {
              transform: 'translateY(-4px)',
            },
          },
        },
      },
    },
  }

  return responsiveFontSizes(deepmerge(base, animated))
}

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<PaletteMode>(() => getStoredMode() ?? 'dark')

  useEffect(() => {
    applyDocumentMode(mode)
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, mode)
    }
  }, [mode])

  const value = useMemo<ColorModeContextValue>(
    () => ({ mode, setMode, toggleMode: () => setMode(prev => (prev === 'light' ? 'dark' : 'light')) }),
    [mode]
  )

  const theme = useMemo(() => buildTheme(mode), [mode])

  return (
    <ColorModeContext.Provider value={value}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </ColorModeContext.Provider>
  )
}

export function useColorMode(): ColorModeContextValue {
  const ctx = useContext(ColorModeContext)
  if (!ctx) throw new Error('useColorMode must be used within AppThemeProvider')
  return ctx
}
