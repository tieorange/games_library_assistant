import React, { useMemo, useRef, useState } from 'react'
import { alpha } from '@mui/material/styles'
import { Box, Button, Stack, Typography, useTheme } from '@mui/material'
import CloudUploadRoundedIcon from '@mui/icons-material/CloudUploadRounded'

type Props = {
  onFile: (file: File) => void
}

export function FileDrop({ onFile }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [isOver, setIsOver] = useState(false)
  const theme = useTheme()
  const inputId = useMemo(() => 'file-input-' + Math.random().toString(36).slice(2), [])

  const handleFiles = (files: FileList | null) => {
    if (files?.[0]) {
      onFile(files[0])
    }
  }

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsOver(true)
  }

  const handleDragLeave = () => {
    setIsOver(false)
  }

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsOver(false)
    handleFiles(event.dataTransfer.files)
  }

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    handleFiles(event.target.files)
  }

  const handleBrowseClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    inputRef.current?.click()
  }

  return (
    <Box
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
      sx={{
        cursor: 'pointer',
        borderRadius: 3,
        border: '1.5px dashed',
        borderColor: isOver ? theme.palette.primary.light : alpha(theme.palette.text.primary, 0.25),
        backgroundColor: alpha(theme.palette.primary.main, isOver ? 0.08 : 0.03),
        px: { xs: 3, md: 4 },
        py: { xs: 3, md: 3.5 },
        transition: 'border-color 160ms ease, background-color 160ms ease, transform 160ms ease',
        '&:hover': {
          transform: 'translateY(-1px)',
          backgroundColor: alpha(theme.palette.primary.main, 0.09),
          borderColor: theme.palette.primary.light,
        },
      }}
    >
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept="application/json"
        hidden
        onChange={handleInputChange}
      />
      <Stack spacing={1.2} alignItems="center" textAlign="center">
        <CloudUploadRoundedIcon color="primary" sx={{ fontSize: 28 }} />
        <Typography variant="body2" color="text.secondary">
          Drag and drop <strong>psn_games.json</strong> here or browse your files
        </Typography>
        <label htmlFor={inputId}>
          <Button variant="outlined" size="small" onClick={handleBrowseClick} aria-label="Import files">
            Choose File
          </Button>
        </label>
      </Stack>
    </Box>
  )
}
