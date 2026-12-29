import { loose } from './arabic.ts';

export const words = (s: string) => loose(s).replace(/[^\u0621-\u064a ]/g, ' ').split(/\s+/).filter(Boolean);

/** Marks the words of `right` that are missing from what was typed, in order. */
export function missed(right: string, typed: string): boolean[] {
  const a = words(right);
  const b = words(typed);
  // longest common subsequence, so one skipped word does not mark all the rest
  const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const out = a.map(() => true);
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) (out[i] = false), i++, j++;
    else if (table[i + 1][j] >= table[i][j + 1]) i++;
    else j++;
  }
  return out;
}
