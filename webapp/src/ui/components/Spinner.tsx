import React from 'react'

export function Spinner() {
  return (
    <div
      className="inline-block w-5 h-5 border-2 border-gray-300 border-t-gray-700 rounded-full animate-spin"
      aria-label="Loading"
    />
  )
}