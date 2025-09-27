import React from 'react'
import { Skeleton as MuiSkeleton, SkeletonProps } from '@mui/material'

type Props = {
  variant?: SkeletonProps['variant']
  width?: SkeletonProps['width']
  height?: SkeletonProps['height']
  sx?: SkeletonProps['sx']
}

export function Skeleton({ variant = 'rounded', width = '100%', height = 24, sx }: Props) {
  return <MuiSkeleton variant={variant} width={width} height={height} sx={sx} />
}
