/**
 * Word edits are stored by word position. When the text changes, keep each edit on the word it was made on (LCS over whitespace tokens) and drop edits whose word is gone.
 * A word retyped in place (a fixed typo, a new spelling) is still the same word: between two matched neighbours (or the ends), a run of changed words
 * that has as many words before as after is paired up in order, so its edits stay.
 */
const tok = (t: string): string[] => t.toLowerCase().split(/\s+/).filter(Boolean);

export function remapEdits<T>(oldText: string, newText: string, edits: Record<number, T>): Record<number, T> {
  const keys = Object.keys(edits); if (!keys.length) return edits;
  const a = tok(oldText), b = tok(newText), n = a.length, m = b.length;
  if (a.length === b.length && a.every((w, i) => w === b[i])) return edits;
  const L: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const map = new Map<number, number>();
  const anchors: [number, number][] = [[-1, -1]];
  for (let i = 0, j = 0; i < n && j < m;) { if (a[i] === b[j]) { map.set(i, j); anchors.push([i, j]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  anchors.push([n, m]);
  for (let q = 1; q < anchors.length; q++) { const [i0, j0] = anchors[q - 1], [i1, j1] = anchors[q], len = i1 - i0 - 1; if (len > 0 && len === j1 - j0 - 1) for (let d = 1; d <= len; d++) map.set(i0 + d, j0 + d); }
  const out: Record<number, T> = {};
  for (const k of keys) { const j = map.get(Number(k)); if (j !== undefined) out[j] = edits[Number(k)]; }
  return out;
}
