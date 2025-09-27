// Simple online/offline helpers without React dependencies.

export function isOnline(): boolean {
  if (typeof navigator === 'undefined') return true
  return navigator.onLine
}

/**
 * Subscribe to browser online/offline status updates.
 * Returns an unsubscribe function.
 */
export function subscribeOnlineStatus(cb: (online: boolean) => void): () => void {
  function onOnline() { cb(true) }
  function onOffline() { cb(false) }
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
}