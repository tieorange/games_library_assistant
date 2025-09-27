import React, { createContext, useContext, useState, useCallback, useEffect } from 'react'

type Toast = {
  id: number
  kind: 'error' | 'info' | 'success'
  text: string
  ts: number
  durationMs: number
}
type PushArg = { kind: Toast['kind']; text: string; durationMs?: number }
type ToastContext = { push: (t: PushArg) => void }

const ToastCtx = createContext<ToastContext>({ push: () => {} })

export function useToast() {
  return useContext(ToastCtx)
}

export function ToastHost({ children }: { children?: any }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const [paused, setPaused] = useState(false)

  const push = useCallback((t: PushArg) => {
    const id = Date.now() + Math.random()
    const ts = Date.now()
    const durationMs = t.durationMs ?? 4000
    setToasts(prev => [...prev, { id, ts, durationMs, kind: t.kind, text: t.text }])
  }, [])

  // Auto-dismiss loop with pause-on-hover
  useEffect(() => {
    const id = setInterval(() => {
      if (paused) return
      setToasts(prev => {
        if (!prev.length) return prev
        const first = prev[0]
        if (Date.now() - first.ts >= first.durationMs) return prev.slice(1)
        return prev
      })
    }, 200)
    return () => clearInterval(id)
  }, [paused])

  // Online/offline awareness toasts (debounced)
  useEffect(() => {
    let lastOnline = typeof navigator !== 'undefined' ? navigator.onLine : true
    let timer: any = null
    function notify(text: string, kind: Toast['kind']) {
      clearTimeout(timer)
      timer = setTimeout(() => push({ kind, text }), 300)
    }
    function onOnline() {
      if (!lastOnline) {
        notify('Back online', 'success')
        lastOnline = true
      }
    }
    function onOffline() {
      if (lastOnline) {
        notify('You are offline', 'info')
        lastOnline = false
      }
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', onOnline)
      window.addEventListener('offline', onOffline)
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline)
        window.removeEventListener('offline', onOffline)
      }
      clearTimeout(timer)
    }
  }, [push])

  const remove = (id: number) => setToasts(prev => prev.filter(t => t.id !== id))

  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div
        className="fixed top-4 right-4 flex flex-col gap-2 z-50"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        aria-live="polite"
        role="status"
      >
        {toasts.map((t) => (
          <button
            key={t.id}
            onClick={() => remove(t.id)}
            className={
              'px-3 py-2 rounded shadow text-sm text-left transition-opacity ' +
              (t.kind === 'error'
                ? 'bg-red-600 text-white'
                : t.kind === 'success'
                ? 'bg-green-600 text-white'
                : 'bg-gray-800 text-white')
            }
            title="Click to dismiss"
          >
            {t.text}
          </button>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}