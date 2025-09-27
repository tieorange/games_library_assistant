import React, { createContext, useContext, useMemo } from 'react'
import RootStore from './stores/RootStore'

type Stores = RootStore

const StoresContext = createContext<Stores | null>(null)

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const stores = useMemo(() => new RootStore(), [])
  return <StoresContext.Provider value={stores}>{children}</StoresContext.Provider>
}

export function useStores(): Stores {
  const ctx = useContext(StoresContext)
  if (!ctx) throw new Error('Stores not available. Wrap app with StoreProvider.')
  return ctx
}