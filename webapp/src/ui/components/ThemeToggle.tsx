import React from 'react'
import { IconButton, Tooltip, Zoom } from '@mui/material'
import Brightness4RoundedIcon from '@mui/icons-material/Brightness4Rounded'
import Brightness7RoundedIcon from '@mui/icons-material/Brightness7Rounded'
import { useColorMode } from '../theme/ThemeProvider'

export function ThemeToggle() {
  const { mode, toggleMode } = useColorMode()
  const isDark = mode === 'dark'

  return (
    <Tooltip title={isDark ? 'Switch to light mode' : 'Switch to dark mode'} TransitionComponent={Zoom} arrow>
      <IconButton color="inherit" aria-label="Toggle theme" onClick={toggleMode} size="large">
        {isDark ? <Brightness7RoundedIcon /> : <Brightness4RoundedIcon />}
      </IconButton>
    </Tooltip>
  )
}
