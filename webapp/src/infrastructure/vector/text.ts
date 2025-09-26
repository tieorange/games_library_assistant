export function normalizeText(s: string): string {
  return s.replace(/\s+/g, ' ').trim()
}

export function truncate(s: string, maxLen = 4000): string {
  return s.length > maxLen ? s.slice(0, maxLen) : s
}

export async function sha256Hex(s: string): Promise<string> {
  const enc = new TextEncoder()
  const data = enc.encode(s)
  const digest = await (globalThis.crypto || (window as any).crypto).subtle.digest('SHA-256', data)
  const bytes = new Uint8Array(digest)
  let hex = ''
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0')
  }
  return hex
}