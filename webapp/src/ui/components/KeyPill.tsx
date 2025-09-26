import React, { useEffect, useState } from 'react'
import { getSettings } from '../../application/settings'

export function KeyPill() {
  const [hasKey, setHasKey] = useState<boolean | null>(null)

  useEffect(() => {
    let mounted = true
    ;(async () => {
      const s = await getSettings()
      if (mounted) setHasKey(!!s.apiKey)
    })()
    return () => { mounted = false }
  }, [])

  const base = 'inline-flex items-center px-2 py-0.5 rounded-full text-xs border'
  const cls =
    hasKey === null
      ? 'bg-gray-100 text-gray-700 border-gray-300 dark:bg-gray-800 dark:text-gray-200 dark:border-gray-700'
      : hasKey
        ? 'bg-green-600 text-white border-green-600'
        : 'bg-red-600 text-white border-red-600'

  return (
    <a href="/settings" title="Open Settings" className={`${base} ${cls}`}>
      {hasKey ? 'Key set' : hasKey === false ? 'No key' : 'Checking…'}
    </a>
  )
}