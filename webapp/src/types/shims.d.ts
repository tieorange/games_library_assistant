/**
 * Temporary type shims so the project type-checks in editor before running `npm install`.
 * Remove this file after installing dependencies.
 */

declare module 'react' {
  export type ReactNode = any
  export function useState<T = any>(initial?: any): [T, (v: T | ((prev: T) => T)) => void]
  export function useEffect(fn: () => any, deps?: any[]): void
  export function useMemo<T = any>(fn: () => T, deps?: any[]): T
  export function useRef<T = any>(v?: T | null): { current: T | null }
  export function useCallback<T extends (...args: any[]) => any>(fn: T, deps?: any[]): T
  export function createContext<T = any>(v?: T): any
  export function useContext<T = any>(ctx: any): T
  const React: any
  export default React
  export as namespace React
}

declare module 'react/jsx-runtime' {
  export const jsx: any
  export const jsxs: any
  export const Fragment: any
  const jsxRuntime: any
  export default jsxRuntime
}

declare module 'react-dom/client' {
  export function createRoot(container: any): { render: (n: any) => void }
  const ReactDOMClient: any
  export default ReactDOMClient
}

declare module 'react-router-dom' {
  export const NavLink: any
  export const Navigate: any
  export const Outlet: any
  export const RouterProvider: any
  export function createBrowserRouter(routes: any): any
  export const Link: any
}

declare module 'vite' {
  export const defineConfig: any
}

declare module '@vitejs/plugin-react' {
  const plugin: any
  export default plugin
}

declare module 'dexie' {
  export default class Dexie {
    constructor(name?: string)
    version(v: number): any
  }
  export type Table<T, K> = any
}

declare module 'zod' {
  export const z: any
  export default z
}

/**
 * Additional globals to satisfy references like React.ReactNode in type positions.
 */
declare global {
  namespace React {
    type ReactNode = any
  }
  namespace JSX {
    interface IntrinsicElements {
      [elem: string]: any
    }
    interface Element {}
  }
}