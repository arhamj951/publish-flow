import type { Text } from './workflow';

export interface Part { kind: 'same' | 'add' | 'del'; text: string }
const MAX_CELLS = 4_000_000;

/** Word-by-word difference. Joining same+del gives `a` back, and same+add gives `b`. */
export function diffWords(a: string, b: string): Part[] {
  const x = a.match(/\s+|\S+/g) ?? [], y = b.match(/\s+|\S+/g) ?? [];
  let start = 0, endX = x.length, endY = y.length;
  while (start < endX && start < endY && x[start] === y[start]) start++;
  while (endX > start && endY > start && x[endX - 1] === y[endY - 1]) { endX--; endY--; }
  const mid: Part[] = [];
  const n = endX - start, m = endY - start;
  if (n * m > MAX_CELLS) {
    mid.push({ kind: 'del', text: x.slice(start, endX).join('') }, { kind: 'add', text: y.slice(start, endY).join('') });
  } else {
    const w = m + 1, len = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
      len[i * w + j] = x[start + i] === y[start + j] ? len[(i + 1) * w + j + 1]! + 1 : Math.max(len[(i + 1) * w + j]!, len[i * w + j + 1]!);
    }
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && x[start + i] === y[start + j]) { mid.push({ kind: 'same', text: x[start + i]! }); i++; j++; }
      else if (i < n && (j >= m || len[(i + 1) * w + j]! >= len[i * w + j + 1]!)) mid.push({ kind: 'del', text: x[start + i++]! });
      else mid.push({ kind: 'add', text: y[start + j++]! });
    }
  }
  return tidy([{ kind: 'same', text: x.slice(0, start).join('') }, ...mid, { kind: 'same', text: x.slice(endX).join('') }]);
}

/** Joins neighbours, and folds a lone space between two changes into them so phrases read as one change. */
function tidy(parts: Part[]): Part[] {
  const out: Part[] = [];
  let del = '', add = '';
  const flush = () => {
    if (del) out.push({ kind: 'del', text: del });
    if (add) out.push({ kind: 'add', text: add });
    del = add = '';
  };
  parts.forEach((p, i) => {
    if (!p.text) return;
    if (p.kind === 'del') del += p.text;
    else if (p.kind === 'add') add += p.text;
    else if (!p.text.trim() && (del || add) && parts[i + 1]?.text && parts[i + 1]!.kind !== 'same') { del += p.text; add += p.text; }
    else {
      flush();
      const last = out.at(-1);
      if (last?.kind === 'same') last.text += p.text; else out.push({ ...p });
    }
  });
  flush();
  return out;
}

export function diffText(from: Text, to: Text): { field: string; parts: Part[] }[] {
  return ([['Title', from.title, to.title], ['Page text', from.body, to.body]] as const)
    .filter(([, a, b]) => a !== b)
    .map(([field, a, b]) => ({ field, parts: diffWords(a, b) }));
}
