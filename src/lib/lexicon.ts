// Works out what an Arabic word can be, with or without vowel marks.
// Pure code: the data is passed in, so the same module runs in tests.
import { loose, strip, vowelFit } from './arabic.ts';

export type LemmaRow = [lemma: string, gloss: string, root: string, kind: string, count: number, form: string, refs: number[][]];
export type VerbTable = { r: string; f: string; t: Record<string, string[]> };
export type VocabRow = { word: string; gloss: string; kind: string; root: string; extra: string; topic: string };

export type Entry = {
  lemma: string;
  gloss: string;
  root: string;
  kind: string;
  form: string;
  plural: string;
  count: number;
  refs: number[][];
  topic: string;
  /** The spelling used in the Quran word tags, when the word occurs there. */
  quran: string;
};

export type Affix = { ar: string; meaning: string };
export type Analysis = {
  entry: Entry;
  stem: string;
  prefixes: Affix[];
  suffix: Affix | null;
  verb: { tense: string; pronoun: string; full: string } | null;
  note: string;
  score: number;
};

export const PRONOUNS = ['هو', 'هي', 'هما', 'هما', 'هم', 'هن', 'أنتَ', 'أنتِ', 'أنتما', 'أنتم', 'أنتن', 'أنا', 'نحن'];
export const PRONOUNS_EN = ['he', 'she', 'they two (m)', 'they two (f)', 'they (m)', 'they (f)', 'you (m)', 'you (f)',
  'you two', 'you all (m)', 'you all (f)', 'I', 'we'];
export const TENSES: Record<string, string> = {
  past: 'past', pres: 'present', subj: 'present after أَنْ / لَنْ', jus: 'present after لَمْ', imp: 'command',
  pastPass: 'past passive (was done)', presPass: 'present passive (is done)',
};

export function parseVocab(tsv: string): VocabRow[] {
  return tsv
    .split('\n')
    .filter((l) => l.trim() && !l.startsWith('#'))
    .map((l) => {
      const [word, gloss, kind, root = '', extra = '', topic = ''] = l.trim().split('|');
      return { word, gloss, kind, root, extra, topic };
    });
}

const PREP_STEMS: Record<string, string> = {
  ب: 'بِ', ل: 'لِ', من: 'مِنْ', عن: 'عَنْ', في: 'فِي', على: 'عَلَى', إلى: 'إِلَى', مع: 'مَعَ',
};

const PREFIXES: Affix[] = [
  { ar: 'و', meaning: 'and' },
  { ar: 'ف', meaning: 'so, then' },
];
const PARTICLES: Affix[] = [
  { ar: 'ب', meaning: 'with, by, in' },
  { ar: 'ل', meaning: 'for, to' },
  { ar: 'ك', meaning: 'like' },
  { ar: 'س', meaning: 'will' },
];
const SUFFIXES: Affix[] = [
  { ar: 'هما', meaning: 'them two, their' },
  { ar: 'كما', meaning: 'you two, your' },
  { ar: 'هم', meaning: 'them, their' },
  { ar: 'هن', meaning: 'them (women), their' },
  { ar: 'كم', meaning: 'you all, your' },
  { ar: 'كن', meaning: 'you (women), your' },
  { ar: 'نا', meaning: 'us, our' },
  { ar: 'ني', meaning: 'me' },
  { ar: 'ها', meaning: 'her, it, its' },
  { ar: 'ه', meaning: 'him, it, his' },
  { ar: 'ك', meaning: 'you, your' },
  { ar: 'ي', meaning: 'me, my' },
];

type Ref = { id: number; full: string; verb?: [tense: string, person: number]; note: string; base: number };

export class Lexicon {
  entries: Entry[] = [];
  private index = new Map<string, Ref[]>();
  private combined = new Map<string, { id: number; prep: string; suffix: Affix }>();

  constructor(lemmas: LemmaRow[], quranForms: Record<string, number[]>, verbs: Record<string, VerbTable>, vocab: VocabRow[]) {
    const byBare = new Map<string, number[]>();
    for (const [lemma, gloss, root, kind, count, form, refs] of lemmas) {
      const id = this.entries.push({ lemma, gloss, root, kind, form, plural: '', count, refs, topic: '', quran: lemma }) - 1;
      const key = strip(lemma);
      byBare.set(key, [...(byBare.get(key) ?? []), id]);
    }
    // The hand written list has clearer meanings, so it takes over matching Quran entries.
    for (const v of vocab) {
      const same = (byBare.get(strip(v.word)) ?? []).find((i) => {
        const e = this.entries[i];
        return vowelFit(v.word, e.lemma) >= 0 && (e.kind === 'verb') === (v.kind === 'verb');
      });
      let id: number;
      if (same === undefined) {
        id = this.entries.push({
          lemma: v.word, gloss: v.gloss, root: v.root, kind: v.kind, form: '', plural: '', count: 0, refs: [], topic: v.topic, quran: '',
        }) - 1;
        byBare.set(strip(v.word), [...(byBare.get(strip(v.word)) ?? []), id]);
      } else {
        id = same;
        Object.assign(this.entries[id], { gloss: v.gloss, topic: v.topic, lemma: v.word });
      }
      if (v.kind !== 'verb') this.entries[id].plural = v.extra;
      this.add(v.word, { id, full: v.word, note: '', base: 6 });
      if (v.kind !== 'verb' && v.extra) this.add(v.extra, { id, full: v.extra, note: 'plural', base: 3 });
    }
    for (const [form, ids] of Object.entries(quranForms)) {
      ids.forEach((id, rank) => this.add(form, { id, full: this.entries[id].lemma, note: '', base: 4 - rank }));
    }
    this.entries.forEach((e, id) => this.add(e.lemma, { id, full: e.lemma, note: '', base: 5 }));
    // Prepositions with a pronoun (به, لهم, منه) are too short to be found by cutting.
    for (const [written, lemma] of Object.entries(PREP_STEMS)) {
      const id = vocab.length ? this.entries.findIndex((e) => e.lemma === lemma) : -1;
      if (id < 0) continue;
      for (const p of SUFFIXES) {
        const end = p.ar === 'ي' || p.ar === 'ني' ? (written === 'من' || written === 'عن' ? 'ني' : 'ي') : p.ar;
        const stem = (written === 'إلى' || written === 'على') ? written.slice(0, -1) + 'ي' : written;
        this.combined.set(loose(stem + end), { id, prep: written, suffix: p });
      }
    }
    for (const [lemma, table] of Object.entries(verbs)) {
      let id = (byBare.get(strip(lemma)) ?? []).find((i) => this.entries[i].kind === 'verb');
      if (id === undefined) continue;
      for (const [tense, row] of Object.entries(table.t)) {
        row.forEach((form, person) => {
          if (!form) return;
          const rare = (tense.endsWith('Pass') ? -3 : 0) + (person === 3 || person === 5 || person === 10 ? -2 : 0);
          this.add(form, { id: id as number, full: form, verb: [tense, person], note: '', base: 3 + rare });
        });
      }
    }
  }

  private add(form: string, ref: Ref) {
    const key = loose(form);
    if (!key) return;
    const list = this.index.get(key);
    if (!list) this.index.set(key, [ref]);
    else if (!list.some((r) => r.id === ref.id && r.verb?.[0] === ref.verb?.[0] && r.verb?.[1] === ref.verb?.[1])) list.push(ref);
  }

  /** All readings of a word, best first. */
  analyze(word: string, limit = 4): Analysis[] {
    const bare = strip(word).replace(/[^\u0621-\u064a]/g, '');
    if (!bare) return [];
    const found: Analysis[] = [];
    const starts: { rest: string; prefixes: Affix[] }[] = [];
    const push = (rest: string, prefixes: Affix[]) => {
      if (rest.length >= 1) starts.push({ rest, prefixes });
    };
    const firsts: { rest: string; prefixes: Affix[] }[] = [{ rest: bare, prefixes: [] }];
    for (const p of PREFIXES) if (bare.startsWith(p.ar) && bare.length > 1) firsts.push({ rest: bare.slice(1), prefixes: [p] });
    for (const f of firsts) {
      const seconds = [f];
      for (const p of PARTICLES) {
        if (f.rest.startsWith(p.ar) && f.rest.length > 2) seconds.push({ rest: f.rest.slice(1), prefixes: [...f.prefixes, p] });
      }
      for (const s of seconds) {
        push(s.rest, s.prefixes);
        const the = { ar: 'ال', meaning: 'the' };
        if (s.rest.startsWith('ال') && s.rest.length > 3) push(s.rest.slice(2), [...s.prefixes, the]);
        // ل + ال is written لل
        if (s.prefixes.at(-1)?.ar === 'ل' && s.rest.startsWith('ل') && s.rest.length > 2) push(s.rest.slice(1), [...s.prefixes, the]);
      }
    }
    for (const f of firsts) {
      const c = this.combined.get(loose(f.rest));
      if (!c) continue;
      found.push({
        entry: this.entries[c.id], stem: c.prep, prefixes: f.prefixes, suffix: c.suffix, verb: null, note: '',
        score: 80 - f.prefixes.length * 9,
      });
    }
    for (const { rest, prefixes } of starts) {
      const ends: { stem: string; suffix: Affix | null }[] = [{ stem: rest, suffix: null }];
      for (const s of SUFFIXES) {
        if (!rest.endsWith(s.ar) || rest.length - s.ar.length < 2) continue;
        const stem = rest.slice(0, -s.ar.length);
        ends.push({ stem, suffix: s });
        if (stem.endsWith('ت')) ends.push({ stem: stem.slice(0, -1) + 'ة', suffix: s });
        if (stem.endsWith('ا')) ends.push({ stem: stem.slice(0, -1) + 'ى', suffix: s });
        if (stem.endsWith('و')) ends.push({ stem: stem + 'ا', suffix: s });
      }
      for (const { stem, suffix } of [...ends]) {
        // Regular endings for two, many and the object form.
        const inflect: [string, string, string][] = [
          ['ات', 'ة', 'plural (women or things)'], ['ات', '', 'plural'], ['ون', '', 'plural'], ['ين', '', 'two or plural'],
          ['ان', '', 'two'], ['و', '', 'plural before "of"'], ['ا', '', 'object form (tanween)'], ['ية', 'ي', 'feminine'],
          ['ة', '', 'feminine'], ['تان', 'ة', 'two'], ['تين', 'ة', 'two'],
        ];
        for (const [end, back, note] of inflect) {
          if (stem.endsWith(end) && stem.length - end.length >= 2) {
            this.collect(found, word, bare, stem.slice(0, -end.length) + back, prefixes, suffix, note, -3);
          }
        }
        this.collect(found, word, bare, stem, prefixes, suffix, '', 0);
      }
    }
    found.sort((a, b) => b.score - a.score);
    const seen = new Set<string>();
    return found
      .filter((a) => {
        const k = a.entry.lemma + '|' + a.entry.kind;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, limit);
  }

  private collect(out: Analysis[], word: string, bare: string, stem: string, prefixes: Affix[], suffix: Affix | null, note: string, bias: number) {
    for (const ref of this.index.get(loose(stem)) ?? []) {
      const entry = this.entries[ref.id];
      const isVerb = entry.kind === 'verb';
      const article = prefixes.some((p) => p.ar === 'ال');
      const will = prefixes.some((p) => p.ar === 'س');
      const small = entry.kind === 'particle' || entry.kind === 'preposition' || entry.kind === 'pronoun';
      if (isVerb && (article || prefixes.some((p) => p.ar === 'ك' || p.ar === 'ب'))) continue;
      if (will && (!isVerb || !ref.verb || !ref.verb[0].startsWith('pres'))) continue;
      if (note && (isVerb || small)) continue;
      if (article && small) continue;
      let score = ref.base * 4 + bias + Math.min(20, Math.log2(entry.count + 1) * 2);
      // Fewer pieces cut off is the better reading.
      score -= prefixes.length * 9 + (suffix ? 10 : 0);
      if (article) score += 12;
      if (strip(word) === strip(stem) && stem === bare) score += 10;
      if (strip(ref.full) !== stem) score -= 4;
      if (stem.length < 2) score -= 20;
      if (!prefixes.length && !suffix && word !== bare) {
        const fit = vowelFit(word, ref.full);
        score += fit < 0 ? -25 : fit * 6;
      }
      out.push({
        entry, stem, prefixes, suffix, note: note || ref.note, score,
        verb: ref.verb ? { tense: ref.verb[0], pronoun: PRONOUNS_EN[ref.verb[1]], full: ref.full } : null,
      });
    }
  }
}
