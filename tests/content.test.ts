import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loose, strip } from '../src/lib/arabic.ts';
import { parseCourse } from '../src/lib/course.ts';
import { explain, wordText, type QWord } from '../src/lib/grammar.ts';
import { Lexicon, parseVocab } from '../src/lib/lexicon.ts';
import { readOpenITI } from '../src/lib/sources.ts';

const read = (p: string) => readFileSync(new URL(`../public/content/ar/${p}`, import.meta.url), 'utf8');
const json = (p: string) => JSON.parse(read(p));
const lexicon = new Lexicon(json('quran_lemmas.json'), json('quran_forms.json'), json('verbs.json'), parseVocab(read('vocab.tsv')));
const units = parseCourse(['course1.md', 'course2.md', 'course3.md', 'course-ma.md'].map(read).join('\n'));
const lessons = units.flatMap((u) => u.lessons);
const toWords = (verse: QWord[2][]): QWord[] => verse.map((segments) => ['', '', segments]);
const tagged = (s: number, a: number) => toWords(json(`quran/${s}.json`)[a - 1]);

test('course files parse and every question has an answer', () => {
  assert.equal(new Set(lessons.map((l) => l.id)).size, lessons.length);
  assert.ok(lessons.length >= 60);
  for (const l of lessons) {
    assert.ok(l.body.trim(), l.id);
    for (const q of l.questions) {
      assert.ok(q.answer, `${l.id}: ${q.q}`);
      if (q.type === 'choice') assert.ok(q.options.length >= 2 && q.options.includes(q.answer), `${l.id}: ${q.q}`);
    }
  }
});

// Verse quotes in lessons must match the Quran text they cite.
const plain = (s: string) =>
  loose(s.replace(/\u0670/g, '\u0627')).replace(/[^\u0621-\u064a ]/g, '').replace(/[اىيوءؤئ]/g, '').replace(/\s+/g, '');

test('quoted verses appear in the verse they cite', () => {
  let checked = 0;
  for (const l of lessons) {
    for (const line of l.body.split('\n')) {
      for (const m of line.matchAll(/\*\*([^*]+)\*\*[^*]*?\(Q (\d+):(\d+)\)/g)) {
        const [, quote, s, a] = m;
        const verse = tagged(Number(s), Number(a)).map(wordText).join(' ');
        assert.ok(plain(verse).includes(plain(quote)), `${l.id}: ${quote} is not in ${s}:${a} (${verse})`);
        checked++;
      }
    }
  }
  assert.ok(checked >= 12, String(checked));
});

const top = (word: string) => {
  const a = lexicon.analyze(word)[0];
  return a ? `${strip(a.entry.lemma)}${a.prefixes.map((p) => ' ' + p.ar).join('')}${a.suffix ? ' +' + a.suffix.ar : ''}` : 'none';
};

test('reads common words with and without attached pieces', () => {
  assert.equal(top('الكتاب'), 'كتاب ال');
  assert.equal(top('وبالعلم'), 'علم و ب ال');
  assert.equal(top('كتابه'), 'كتاب +ه');
  assert.equal(top('للطلاب'), 'طالب ل ال');
  assert.equal(top('مدرستهم'), 'مدرسة +هم');
  assert.equal(top('يكتبون'), 'كتب');
  assert.equal(top('سيقول'), 'قال س');
  assert.equal(top('فقلت'), 'قال ف');
  assert.equal(top('من'), 'من');
  assert.equal(top('الله'), 'الله');
});

test('explains every Quran word without failing', () => {
  let words = 0;
  for (const f of readdirSync(new URL('../public/content/ar/quran', import.meta.url))) {
    if (f === 'index.json') continue;
    for (const tags of json(`quran/${f}`)) {
      const verse = toWords(tags);
      verse.forEach((_: unknown, i: number) => {
        assert.ok(explain(verse, i).labels.length);
        words++;
      });
    }
  }
  assert.equal(words, 77429);
  const verse = tagged(1, 2);
  assert.match(explain(verse, 1).why.join(' '), /preposition ل/);
  assert.match(explain(verse, 2).why.join(' '), /مضاف إليه/);
});

test('reads a preposition with a pronoun', () => {
  assert.equal(top('به'), 'ب +ه');
  assert.equal(top('لهم'), 'ل +هم');
  assert.equal(top('وعليه'), 'على و +ه');
  assert.equal(top('منه'), 'من +ه');
});

test('nothing that is not ours to republish is bundled', () => {
  const names = readdirSync(new URL('../public/content/ar', import.meta.url));
  assert.deepEqual(names.filter((n) => /tafsir|books|hadith/.test(n)), []);
  assert.ok(json('quran_lemmas.json').every((l: unknown[]) => l[1] === ''), 'no downloaded meanings in the word list');
  assert.ok(json('quran/1.json').every((v: unknown[]) => Array.isArray(v[0])), 'no translations in the verse files');
});

test('reads the classical book format', () => {
  const book = readOpenITI('######OpenITI#\n#META# x :: y\n#META#Header#End#\n\n### | باب الإعراب\n# الإعراب هو تغيير أواخر الكلم أو\n~~تقديرا. PageV01P005\n# قال @QB@ قل هو @QE@ ms1\n# | 2 - باب\n~~طويل\n# نص');
  assert.deepEqual(book, [
    { title: 'باب الإعراب', paragraphs: ['الإعراب هو تغيير أواخر الكلم أو تقديرا.', 'قال ﴿ قل هو ﴾'] },
    { title: '2 - باب طويل', paragraphs: ['نص'] },
  ]);
});

test('knows the forms of ليس', () => {
  assert.equal(top('لست'), 'ليس');
  assert.equal(top('وليسوا'), 'ليس و');
});
