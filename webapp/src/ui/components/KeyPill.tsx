import React, { useEffect, useState } from 'react'
import { getSettings } from '../../application/settings'

export function KeyPill() {
  const [hasKey, setHasKey] = useState<boolean | null>(null)
  const [online, setOnline] = useState<boolean>(typeof navigator === 'undefined' ? true : navigator.onLine)

  useEffect(() => {
    let mounted = true
    ;(async () => {
      const s = await getSettings()
      if (mounted) setHasKey(!!s.apiKey)
    })()
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    function onOnline() { setOnline(true) }
    function onOffline() { setOnline(false) }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', onOnline)
      window.addEventListener('offline', onOffline)
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline)
        window.removeEventListener('offline', onOffline)
      }
    }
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
      {!online && <span className="inline-block w-2 h-2 rounded-full bg-amber-400 mr-1" title="Offline" />}
      {hasKey ? 'Key set' : hasKey === false ? 'No key' : 'Checking…'}
    </a>
  )
}