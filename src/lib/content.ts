// Loads the bundled files for the chosen language. Another language is another folder.
import { useEffect, useState } from 'react';
import { parseCourse, type Unit } from './course.ts';
import type { QWord } from './grammar.ts';
import { Lexicon, parseVocab, type LemmaRow, type VerbTable, type VocabRow } from './lexicon.ts';
import { BOOKS, download, downloadText, pickGloss, readHadith, readOpenITI, readTafsir, readVerses, readWords, URLS, type Meanings } from './sources.ts';
export type { Hadith } from './sources.ts';

const BASE = './content';
const cache = new Map<string, Promise<unknown>>();

function load<T>(path: string, read: (r: Response) => Promise<T> = (r) => r.json()): Promise<T> {
  let p = cache.get(path) as Promise<T> | undefined;
  if (!p) {
    p = fetch(`${BASE}/${path}`).then((r) => {
      if (!r.ok) throw new Error(`Could not open ${path}`);
      return read(r);
    });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p;
}
const text = (path: string) => load(path, (r) => r.text());

export type Surah = { n: number; ar: string; en: string; verses: number };
export type Verse = [translation: string, words: QWord[]];
export type Sample = { id: string; title: string; titleAr: string; level: number; sentences: [string, string][] };
type LemmaFile = [...LemmaRow, glossRefs: number[][]][];

export type Core = {
  units: Unit[];
  /** The Moroccan course. */
  darija: Unit[];
  lexicon: Lexicon;
  verbs: Record<string, VerbTable>;
  vocab: VocabRow[];
  surahs: Surah[];
  samples: Sample[];
  quranWords: number;
  /** False when the word meanings could not be downloaded yet. */
  hasMeanings: boolean;
};

let words: Promise<Meanings> | undefined;
function meanings(): Promise<Meanings> {
  if (!words) {
    words = download<Parameters<typeof readWords>[0]>(URLS.words).then(readWords);
    words.catch(() => (words = undefined));
  }
  return words;
}

export async function loadCore(lang: string): Promise<Core> {
  const [c1, c2, c3, ma, vocabText, lemmas, forms, verbs, surahs, samples] = await Promise.all([
    text(`${lang}/course1.md`),
    text(`${lang}/course2.md`),
    text(`${lang}/course3.md`),
    text(`${lang}/course-ma.md`),
    text(`${lang}/vocab.tsv`),
    load<LemmaFile>(`${lang}/quran_lemmas.json`),
    load<Record<string, number[]>>(`${lang}/quran_forms.json`),
    load<Record<string, VerbTable>>(`${lang}/verbs.json`),
    load<Surah[]>(`${lang}/quran/index.json`),
    load<Sample[]>(`${lang}/texts.json`),
  ]);
  const vocab = parseVocab(vocabText);
  const found = await meanings().catch(() => null);
  const rows = lemmas.map(([lemma, , root, kind, count, form, refs, glossRefs]): LemmaRow =>
    [lemma, found ? pickGloss(found, glossRefs) : '', root, kind, count, form, refs]);
  return {
    hasMeanings: !!found,
    units: parseCourse([c1, c2, c3].join('\n')),
    darija: parseCourse(ma),
    lexicon: new Lexicon(rows, forms, verbs, vocab),
    verbs,
    vocab,
    surahs,
    samples,
    quranWords: lemmas.reduce((n, l) => n + l[4], 0),
  };
}

/** The bundled word tags, with meanings and translation added when they can be downloaded. */
export async function loadSurah(lang: string, n: number): Promise<Verse[]> {
  const [verses, found, english] = await Promise.all([
    load<QWord[2][][]>(`${lang}/quran/${n}.json`),
    meanings().catch(() => null),
    download<Parameters<typeof readVerses>[0]>(URLS.verses(n)).then(readVerses, () => [] as string[]),
  ]);
  return verses.map((tagged, i): Verse => [
    english[i] ?? '',
    tagged.map((segments, w): QWord => {
      const [gloss, translit] = found?.[`${n}:${i + 1}`]?.[w] ?? ['', ''];
      return [gloss, translit, segments];
    }),
  ]);
}
export const loadTafsir = (_lang: string, book: string, n: number) =>
  download<Parameters<typeof readTafsir>[0]>(URLS.tafsir(book, n)).then(readTafsir);
export async function loadHadith(_lang: string, book: string) {
  const [ar, en] = await Promise.all([
    download<Parameters<typeof readHadith>[0]>(URLS.hadith('ara-' + book)),
    download<Parameters<typeof readHadith>[1]>(URLS.hadith('eng-' + book)),
  ]);
  return readHadith(ar, en);
}

export const loadBook = (book: string) =>
  downloadText(URLS.openiti(BOOKS.find((b) => b.id === book)!.path)).then(readOpenITI);

/** Loads something and keeps it in component state. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]): { data?: T; error?: string } {
  const [result, set] = useState<{ data?: T; error?: string; key?: string }>({});
  const key = JSON.stringify(deps);
  useEffect(() => {
    let live = true;
    fn().then(
      (data) => live && set({ data, key }),
      (e: Error) => live && set({ error: e.message, key }),
    );
    return () => {
      live = false;
    };
  }, [key]);
  return result.key === key ? result : {};
}
