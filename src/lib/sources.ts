// Texts that are not ours to republish. The app downloads them on the phone from their
// publishers' public addresses and keeps a copy for reading offline.

const CDN = 'https://cdn.jsdelivr.net';

export const URLS = {
  words: `${CDN}/npm/@kmaslesa/holy-quran-word-by-word-full-data@1.0.6/data.json`,
  verses: (surah: number) => `${CDN}/npm/quran-json@3.1.2/dist/chapters/en/${surah}.json`,
  tafsir: (book: string, surah: number) =>
    `${CDN}/gh/spa5k/tafsir_api@v1.4.1/tafsir/${book === 'jalalayn' ? 'ar-tafsir-al-jalalayn' : 'ar-tafsir-muyassar'}/${surah}.json`,
  hadith: (edition: string) => `${CDN}/gh/fawazahmed0/hadith-api@1/editions/${edition}.json`,
  // Too large a collection for the CDN, so straight from GitHub at a fixed version.
  openiti: (path: string) => `https://raw.githubusercontent.com/OpenITI/${path}`,
};

/** Classical books from the OpenITI corpus (CC BY-NC-SA 4.0). */
export const BOOKS = [
  {
    id: 'ajurrumiyya', title: 'Al-Ajurrumiyya', ar: 'متن الآجرومية',
    about: 'The classic first book of Arabic grammar, a few pages long.',
    path: '0725AH/1776694f4dc0e984e66c5bb5f91b00833ba23f43/data/0723IbnAjrum/0723IbnAjrum.Ajrumiyya/0723IbnAjrum.Ajrumiyya.Shamela0011371-ara1',
  },
  {
    id: 'riyad', title: 'Riyad al-Salihin', ar: 'رياض الصالحين',
    about: 'Al-Nawawi’s well-known collection, arranged by topic.',
    path: '0700AH/8621ae635a0a4355a236b1669697969da067d187/data/0676Nawawi/0676Nawawi.RiyadSalihin/0676Nawawi.RiyadSalihin.JK000073-ara2',
  },
];

export type Chapter = { title: string; paragraphs: string[] };

/** Reads the OpenITI text format: headings, paragraphs that start with "#", and "~~" continuation lines. */
export function readOpenITI(text: string): Chapter[] {
  const body = text.split('#META#Header#End#')[1] ?? text;
  const chapters: Chapter[] = [];
  let paragraph = '';
  const clean = (t: string) =>
    t.replace(/PageV\d+P\d+/g, '').replace(/\bms\d+\b/g, '').replace(/@QB@/g, '﴿').replace(/@QE@/g, '﴾')
      .replace(/@[A-Z0-9_]+@?/g, '').replace(/%/g, ' … ').replace(/\s+/g, ' ').trim();
  const flush = () => {
    const t = clean(paragraph);
    paragraph = '';
    if (!/[\u0621-\u064a]/.test(t)) return;
    if (!chapters.length) chapters.push({ title: 'Opening', paragraphs: [] });
    chapters.at(-1)!.paragraphs.push(t);
  };
  let headingOpen = false;
  for (const line of body.split('\n')) {
    // A long heading can run on to "~~" lines.
    if (headingOpen && line.startsWith('~~')) {
      chapters.at(-1)!.title = clean(`${chapters.at(-1)!.title} ${line.slice(2)}`);
      continue;
    }
    headingOpen = false;
    const heading = line.match(/^(?:### \|+|# \|)\s*(.*)$/);
    if (heading) {
      flush();
      chapters.push({ title: clean(heading[1].replace(/\bAUTO\b/, '')), paragraphs: [] });
      headingOpen = true;
    } else if (line.startsWith('~~')) paragraph += ' ' + line.slice(2);
    else if (line.startsWith('# ')) {
      flush();
      paragraph = line.slice(2);
    } else if (!line.startsWith('#')) paragraph += ' ' + line;
  }
  flush();
  return chapters.filter((c) => c.paragraphs.length);
}

/** For each verse ("2:255"), the meaning and Latin spelling of each word. */
export type Meanings = Record<string, [gloss: string, translit: string][]>;
export type Hadith = { n: number; ar: string; en: string };

type WordsFile = { ayahs: { words: ({ char_type_name: string; position: number; parentAyahVerseKey: string; translation?: { text?: string }; transliteration?: { text?: string } } | null)[] }[] }[];

export function readWords(pages: WordsFile): Meanings {
  const out: Meanings = {};
  for (const page of pages) {
    for (const aya of page.ayahs) {
      for (const w of aya.words) {
        if (w?.char_type_name !== 'word') continue;
        (out[w.parentAyahVerseKey] ??= [])[w.position - 1] = [w.translation?.text ?? '', w.transliteration?.text ?? ''];
      }
    }
  }
  return out;
}

export const readVerses = (file: { verses: { id: number; translation: string }[] }) =>
  file.verses.map((v) => v.translation);

export function readTafsir(rows: { ayah: number | string; text: string }[]): string[] {
  const out: string[] = [];
  for (const r of rows) out[Number(r.ayah) - 1] = r.text;
  return Array.from(out, (t) => t ?? '');
}

type HadithFile = { hadiths: { hadithnumber: number; text: string }[] };

export function readHadith(ar: HadithFile, en: HadithFile): Hadith[] {
  const english = new Map(en.hadiths.map((h) => [h.hadithnumber, h.text]));
  return ar.hadiths
    .filter((h) => h.text.trim())
    .map((h) => ({ n: h.hadithnumber, ar: h.text.trim(), en: (english.get(h.hadithnumber) ?? '').trim() }));
}

/** The most common meaning among the places a word occurs. */
export function pickGloss(meanings: Meanings, refs: number[][]): string {
  const count = new Map<string, number>();
  for (const [s, a, w] of refs) {
    const gloss = meanings[`${s}:${a}`]?.[w - 1]?.[0].trim().replace(/[.,;:!?]+$/, '');
    if (gloss) count.set(gloss, (count.get(gloss) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

const STORE = 'downloads-v1';
const memory = new Map<string, Promise<unknown>>();

async function get(url: string, asText: boolean): Promise<unknown> {
  const store = typeof caches === 'undefined' ? undefined : await caches.open(STORE);
  const saved = await store?.match(url);
  if (saved) return asText ? saved.text() : saved.json();
  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(90_000) });
  } catch {
    throw new Error('This needs the internet the first time. Connect and try again.');
  }
  if (!response.ok) throw new Error(`The download failed (${response.status}). Try again later.`);
  const copy = response.clone();
  const data = await (asText ? response.text() : response.json()); // only keep a file that arrived whole
  await store?.put(url, copy).catch(() => {});
  return data;
}

/** Downloads once, then reads from the phone. */
export function download<T>(url: string, asText = false): Promise<T> {
  let p = memory.get(url);
  if (!p) {
    p = get(url, asText);
    memory.set(url, p);
    p.catch(() => memory.delete(url));
  }
  return p as Promise<T>;
}

export const downloadText = (url: string) => download<string>(url, true);

/** Everything a reader needs when there is no internet. */
export function allUrls(): string[] {
  const surahs = Array.from({ length: 114 }, (_, i) => i + 1);
  // Bukhari and Muslim are large, so they are only fetched when opened.
  return [
    ...BOOKS.map((b) => URLS.openiti(b.path)),
    URLS.words,
    ...['nawawi', 'qudsi'].flatMap((b) => [URLS.hadith('ara-' + b), URLS.hadith('eng-' + b)]),
    ...surahs.map(URLS.verses),
    ...surahs.map((s) => URLS.tafsir('muyassar', s)),
    ...surahs.map((s) => URLS.tafsir('jalalayn', s)),
  ];
}

export async function downloadAll(onProgress: (done: number, total: number) => void): Promise<void> {
  await navigator.storage?.persist?.();
  const urls = allUrls();
  let next = 0;
  let done = 0;
  async function worker() {
    while (next < urls.length) {
      const url = urls[next++];
      await download(url, url.includes('/OpenITI/'));
      onProgress(++done, urls.length);
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
}
