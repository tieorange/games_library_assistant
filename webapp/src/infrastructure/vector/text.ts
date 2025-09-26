export function normalizeText(s: string): string {
  return s.replace(/\s+/g, ' ').trim()
}

export function truncate(s: string, maxLen = 4000): string {
  return s.length > maxLen ? s.slice(0, maxLen) : s
}