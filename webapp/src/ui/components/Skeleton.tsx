import React from 'react'

type Props = { className?: string }

export function Skeleton({ className }: Props) {
  return (
    <div
      className={
        'animate-pulse bg-gradient-to-r from-gray-200 via-gray-100 to-gray-200 dark:from-gray-700 dark:via-gray-600 dark:to-gray-700 rounded ' +
        (className || '')
      }
      aria-hidden="true"
    />
  )
}