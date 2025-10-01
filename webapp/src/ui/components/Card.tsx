import React from 'react'
import {
  Box,
  Chip,
  Fade,
  Grow,
  Link,
  Paper,
  Stack,
  Typography,
  useTheme,
} from '@mui/material'
import { alpha } from '@mui/material/styles'
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded'
import SafeImage from './SafeImage'

export type GameCardProps = {
  id?: string
  title: string
  imageUrl?: string
  platform?: string
  storeUrl?: string
  tags?: string[]
  description?: string
  footer?: React.ReactNode
  right?: React.ReactNode
  className?: string
}

export function Card({
  title,
  imageUrl,
  platform,
  storeUrl,
  tags = [],
  description,
  footer,
  right,
  className,
}: GameCardProps) {
  const theme = useTheme()

  return (
    <Grow in timeout={320} appear>
      <Paper
        elevation={2}
        className={className}
        sx={{
          display: 'flex',
          gap: 2,
          p: { xs: 2, sm: 2.5 },
          borderRadius: 3,
          backgroundImage:
            theme.palette.mode === 'light'
              ? 'linear-gradient(135deg, rgba(255,255,255,0.9), rgba(245,247,255,0.6))'
              : 'linear-gradient(135deg, rgba(23,27,39,0.95), rgba(28,34,48,0.7))',
          boxShadow: theme.shadows[2],
          '&:hover': {
            boxShadow: theme.shadows[6],
            backgroundColor: alpha(theme.palette.background.paper, 0.9),
          },
        }}
      >
        <Box
          sx={{
            position: 'relative',
            borderRadius: 2,
            overflow: 'hidden',
            width: { xs: 92, sm: 112 },
            height: { xs: 92, sm: 112 },
            flexShrink: 0,
            background: alpha(theme.palette.divider, 0.18),
          }}
        >
          <SafeImage
            src={imageUrl}
            alt={title}
            fallbackKey={title}
            className="w-full h-full object-cover"
          />
          {/* TODO: add client-side image caching layer here for repeated visits (service worker / IndexedDB) */}
        </Box>

        <Stack spacing={1} sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" alignItems="flex-start" spacing={1} justifyContent="space-between">
            <Typography variant="h6" component="h3" noWrap>{title}</Typography>
            {right}
          </Stack>

          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
            {platform && (
              <Chip size="small" color="primary" variant="outlined" label={platform} />
            )}
            {storeUrl && (
              <Link
                href={storeUrl}
                target="_blank"
                rel="noreferrer"
                underline="hover"
                sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontWeight: 600 }}
              >
                Store <OpenInNewRoundedIcon fontSize="inherit" />
              </Link>
            )}
          </Stack>

          {tags.length > 0 && (
            <Fade in timeout={260}>
              <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
                {tags.slice(0, 6).map(tag => (
                  <Chip
                    key={tag}
                    size="small"
                    label={tag}
                    variant="outlined"
                    sx={{
                      borderRadius: '999px',
                      borderColor: alpha(theme.palette.text.primary, 0.12),
                    }}
                  />
                ))}
                {tags.length > 6 && (
                  <Typography variant="caption" color="text.secondary">
                    +{tags.length - 6} more
                  </Typography>
                )}
              </Stack>
            </Fade>
          )}

          {description && (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{
                mt: 0.5,
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}
            >
              {description}
            </Typography>
          )}

          {footer && (
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
              {footer}
            </Typography>
          )}
        </Stack>
      </Paper>
    </Grow>
  )
}
