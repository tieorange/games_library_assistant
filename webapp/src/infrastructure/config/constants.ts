// Central configuration constants for stability and resilience.
// Keep this file framework-agnostic (no React/DOM imports).

export const OPENAI_TIMEOUT_MS = 30_000
export const OPENAI_MAX_RETRIES = 2
export const OPENAI_RETRY_BASE_MS = 600

export const EMBED_BATCH_SIZE = 32

export const QUERY_MAX_FACTS_PER_GAME = 200
export const QUERY_REASON_MAX_CHARS = 240

export const IDLE_YIELD_MS = 0