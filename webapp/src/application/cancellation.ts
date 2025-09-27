// Cooperative cancellation and yielding utilities.
// Keep framework-agnostic (no React/DOM).

import { IDLE_YIELD_MS } from '../infrastructure/config/constants'

export type Cancelable = {
  signal: AbortSignal
  cancel: () => void
}

/**
 * Create a cancelable object with AbortSignal and cancel() method.
 * Useful for wiring "Cancel" buttons to long-running tasks.
 */
export function createCancelable(): Cancelable {
  const ac = new AbortController()
  return {
    signal: ac.signal,
    cancel: () => ac.abort(),
  }
}

/**
 * Yield back to the event loop to keep UI responsive during long operations.
 * Defaults to IDLE_YIELD_MS (0 = microtask yield).
 */
export async function idleYield(ms: number = IDLE_YIELD_MS): Promise<void> {
  if (ms <= 0) {
    // Let microtasks run
    await Promise.resolve()
    return
  }
  await new Promise<void>((resolve) => setTimeout(resolve, ms))
}