export interface DiffPart { text: string; kind: 'same' | 'del' | 'add' }

/** Word-level diff of `from` against `to` (longest common subsequence):
 *  'del' words are only in `from`, 'add' words only in `to`. */
export function wordDiff(from: string, to: string): DiffPart[] {
  const a = from.trim().split(/\s+/);
  const b = to.trim().split(/\s+/);
  const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const parts: DiffPart[] = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { parts.push({ text: a[i++], kind: 'same' }); j++; }
    // Removed word first, then its replacement: "friends friends'" reads as a swap
    else if (i < a.length && (j >= b.length || lcs[i + 1][j] >= lcs[i][j + 1])) parts.push({ text: a[i++], kind: 'del' });
    else parts.push({ text: b[j++], kind: 'add' });
  }
  return parts;
}
