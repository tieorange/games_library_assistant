import React, { createContext, useContext, useState, useCallback, useEffect } from 'react'

type Toast = { id: number, kind: 'error' | 'info' | 'success', text: string }
type ToastContext = { push: (t: Omit<Toast, 'id'>) => void }

const ToastCtx = createContext<ToastContext>({ push: () => {} })

export function useToast() {
  return useContext(ToastCtx)
}

export function ToastHost({ children }: { children?: any }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random()
    ;(setToasts as any)((prev: Toast[]) => [...prev, { id, ...t }])
  }, [])
  useEffect(() => {
    const timer = setInterval(() => {
      ;(setToasts as any)((prev: Toast[]) => prev.slice(1))
    }, 3500)
    return () => clearInterval(timer)
  }, [])
  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="fixed bottom-4 right-4 flex flex-col gap-2 z-50">
        {toasts.map((t: any) => (
          <div
            key={t.id}
            className={
              "px-3 py-2 rounded shadow text-sm " +
              (t.kind === 'error' ? 'bg-red-600 text-white' :
               t.kind === 'success' ? 'bg-green-600 text-white' : 'bg-gray-800 text-white')
            }
          >
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}