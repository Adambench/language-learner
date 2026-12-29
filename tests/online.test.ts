// Checks the downloads the app makes on the phone. Runs only with ONLINE=1 (the build server).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { strip } from '../src/lib/arabic.ts';
import { Lexicon, parseVocab } from '../src/lib/lexicon.ts';
import { BOOKS, download, downloadText, pickGloss, readHadith, readOpenITI, readTafsir, readVerses, readWords, URLS } from '../src/lib/sources.ts';

const read = (p: string) => readFileSync(new URL(`../public/content/ar/${p}`, import.meta.url), 'utf8');
const json = (p: string) => JSON.parse(read(p));
const skip = process.env.ONLINE !== '1';
const get = <T>(url: string) => download<T>(url);

test('word meanings match the bundled word tags', { skip }, async () => {
  const meanings = readWords(await get(URLS.words));
  for (const s of [1, 2, 9, 114]) {
    json(`quran/${s}.json`).forEach((verse: unknown[], i: number) => {
      assert.equal(meanings[`${s}:${i + 1}`]?.length, verse.length, `${s}:${i + 1}`);
    });
  }
  const lemmas = json('quran_lemmas.json');
  const withMeaning = lemmas.filter((l: unknown[]) => pickGloss(meanings, l[7] as number[][])).length;
  assert.ok(withMeaning > lemmas.length * 0.98, String(withMeaning));
});

test('translation, tafsir and hadith download and read', { skip }, async () => {
  assert.equal(readVerses(await get(URLS.verses(112))).length, 4);
  const texts: string[] = [];
  for (const book of ['muyassar', 'jalalayn']) {
    for (const s of [2, 36, 67]) texts.push(...readTafsir(await get(URLS.tafsir(book, s))));
  }
  for (const book of ['nawawi', 'qudsi']) {
    const hadith = readHadith(await get(URLS.hadith('ara-' + book)), await get(URLS.hadith('eng-' + book)));
    assert.ok(hadith.length >= 40, book);
    texts.push(...hadith.map((h) => h.ar));
  }
  const lexicon = new Lexicon(json('quran_lemmas.json'), json('quran_forms.json'), json('verbs.json'), parseVocab(read('vocab.tsv')));
  const words = texts.join(' ').match(/[\u0621-\u065f\u0670\u0671]+/g)!.filter((w) => strip(w));
  const share = words.filter((w) => lexicon.analyze(w, 1).length).length / words.length;
  console.log(`words found in the books: ${(share * 100).toFixed(1)}% of ${words.length}`);
  assert.ok(share > 0.85, String(share));
});

test('classical books and the two large hadith collections download and read', { skip }, async () => {
  for (const book of BOOKS) {
    const chapters = readOpenITI(await downloadText(URLS.openiti(book.path)));
    const paragraphs = chapters.flatMap((c) => c.paragraphs);
    console.log(`book ${book.id}: ${chapters.length} chapters, ${paragraphs.length} paragraphs`);
    assert.ok(chapters.length >= 5 && paragraphs.length >= 40, book.id);
    assert.ok(!paragraphs.some((p) => /PageV|@|~~|#/.test(p)), `${book.id} still has file marks`);
  }
  for (const book of ['bukhari', 'muslim']) {
    const hadith = readHadith(await get(URLS.hadith('ara-' + book)), await get(URLS.hadith('eng-' + book)));
    assert.ok(hadith.length > 3000, `${book} ${hadith.length}`);
    assert.equal(new Set(hadith.map((h) => h.n)).size, hadith.length, `${book} numbers repeat`);
  }
});
