// Lightweight logger controlled by localStorage flag "debug" or ?debug=1/0 URL param.
// No-op unless explicitly enabled via flag. Works in both dev and prod.
//
// Usage:
//   import { logger } from './logger'
//   logger.debug('message', { data })
//   logger.info('started')
//   logger.warn('careful')
//   logger.error('failed', err)
//
// Enable temporarily via URL:  ?debug=1  (persists to localStorage)
// Disable explicitly:          ?debug=0

type ConsoleMethod = 'debug' | 'info' | 'warn' | 'error'

// Apply URL debug toggle on first import
;(function applyDebugToggleFromURL() {
  try {
    if (typeof window === 'undefined') return
    const sp = new URLSearchParams(window.location.search)
    if (!sp.has('debug')) return
    const v = (sp.get('debug') || '').trim()
    if (v === '1' || v.toLowerCase() === 'true') {
      localStorage.setItem('debug', '1')
    } else {
      // Treat any non-true value as disable
      localStorage.setItem('debug', '0')
    }
  } catch {
    // ignore
  }
})()

function isEnabled(): boolean {
  try {
    return localStorage.getItem('debug') === '1'
  } catch {
    return false
  }
}

function prefix(method: ConsoleMethod) {
  const ts = new Date().toISOString()
  return `[app][${method}][${ts}]`
}

function log(method: ConsoleMethod, ...args: any[]) {
  if (!isEnabled()) return
  const p = prefix(method)
  // eslint-disable-next-line no-console
  ;(console[method] || console.log).apply(console, [p, ...args])
}

export const logger = {
  enabled: isEnabled,
  setEnabled(v: boolean) {
    try {
      localStorage.setItem('debug', v ? '1' : '0')
    } catch {
      // ignore
    }
  },
  debug: (...args: any[]) => log('debug', ...args),
  info: (...args: any[]) => log('info', ...args),
  warn: (...args: any[]) => log('warn', ...args),
  error: (...args: any[]) => log('error', ...args),
}