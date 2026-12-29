// Small helpers for Arabic spelling. No DOM and no Capacitor here, so tests can import it.

/** Vowel marks, Quran annotation marks and the stretching line. */
export const MARKS = /[\u064b-\u0655\u0670\u06d6-\u06ed\u0640\u08d3-\u08ff]/g;

export function strip(word: string): string {
  return word.replace(MARKS, '').replace(/ٱ/g, 'ا');
}

/** Treats the different hamza and alif spellings as the same letter. */
export function loose(word: string): string {
  return strip(word).replace(/[أإآ]/g, 'ا');
}

export const hasArabic = (s: string) => /[\u0621-\u064a]/.test(s);

/** Splits a line into Arabic words and the text between them. */
export function tokens(line: string): { text: string; word: boolean }[] {
  return line
    .split(/([\u0621-\u0655\u0670-\u06d3\u06d5-\u06ed]+)/)
    .filter((t) => t !== '')
    .map((text) => ({ text, word: hasArabic(text) }));
}

function letters(word: string): { base: string; marks: string }[] {
  const out: { base: string; marks: string }[] = [];
  for (const ch of word) {
    if (/[\u064b-\u0652]/.test(ch)) {
      if (out.length) out[out.length - 1].marks += ch;
    } else if (!ch.match(MARKS)) {
      out.push({ base: ch, marks: '' });
    }
  }
  return out;
}

/**
 * How well the vowel marks written on `typed` fit `full`. Returns -1 when they
 * contradict each other, otherwise the number of marks that agree. The last
 * letter is ignored because its vowel changes with the grammar.
 */
export function vowelFit(typed: string, full: string): number {
  const a = letters(typed);
  const b = letters(full);
  if (a.length !== b.length) return 0;
  let agree = 0;
  for (let i = 0; i < a.length - 1; i++) {
    for (const mark of a[i].marks) {
      if (!b[i].marks) continue;
      if (b[i].marks.includes(mark)) agree++;
      else if (mark !== '\u0652') return -1;
    }
  }
  return agree;
}
