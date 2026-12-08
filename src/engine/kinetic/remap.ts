/** Word edits are stored by word position. When the text changes, keep each edit on the word it was made on (LCS over whitespace tokens) and drop edits whose word is gone. */
const tok = (t: string): string[] => t.toLowerCase().split(/\s+/).filter(Boolean);

export function remapEdits<T>(oldText: string, newText: string, edits: Record<number, T>): Record<number, T> {
  const keys = Object.keys(edits); if (!keys.length) return edits;
  const a = tok(oldText), b = tok(newText), n = a.length, m = b.length;
  if (a.length === b.length && a.every((w, i) => w === b[i])) return edits;
  const L: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const map = new Map<number, number>();
  for (let i = 0, j = 0; i < n && j < m;) { if (a[i] === b[j]) { map.set(i, j); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  const out: Record<number, T> = {};
  for (const k of keys) { const j = map.get(Number(k)); if (j !== undefined) out[j] = edits[Number(k)]; }
  return out;
}
