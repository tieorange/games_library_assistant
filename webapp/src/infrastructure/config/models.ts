export const EMBEDDING_MODELS = [
  'text-embedding-3-small',
  'text-embedding-3-large'
] as const

export const REASONING_MODELS = [
  'gpt-4o-mini',
  'gpt-4o'
] as const

export const DEFAULTS = {
  embedding: 'text-embedding-3-small',
  reasoning: 'gpt-4o-mini'
}