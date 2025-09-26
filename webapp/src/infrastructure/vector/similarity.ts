export function cosineSim(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0
  let dot = 0, na = 0, nb = 0
  for (let i = 0; i < a.length; i++) {
    const ai = a[i] ?? 0
    const bi = b[i] ?? 0
    dot += ai * bi
    na += ai * ai
    nb += bi * bi
  }
  if (na === 0 || nb === 0) return 0
  return dot / (Math.sqrt(na) * Math.sqrt(nb))
}

export function topKByCosine(
  query: number[],
  vectors: { id: string, v: number[] }[],
  k: number
): { id: string, score: number }[] {
  const scores = vectors.map(x => ({ id: x.id, score: cosineSim(query, x.v) }))
  scores.sort((a, b) => b.score - a.score)
  return scores.slice(0, Math.max(0, Math.min(k, scores.length)))
}