import type { Core } from '../lib/content.ts';
import { loadSurah, useLoad } from '../lib/content.ts';
import { explain, stemOf, wordText } from '../lib/grammar.ts';
import { TEACHER } from '../lib/helper.ts';
import { TENSES, type Analysis, type Entry } from '../lib/lexicon.ts';
import { isKnown, learn, markKnown, useStore, wordKey } from '../lib/store.ts';
import type { Picked } from './Ar.tsx';
import { Chat } from './Chat.tsx';
import { Sheet } from './Sheet.tsx';

export function EntryActions({ entry }: { entry: Entry }) {
  const s = useStore();
  const known = isKnown(s, entry);
  const learning = !!s.cards[wordKey(entry)];
  return (
    <div className="row">
      <button className={known ? 'on' : ''} onClick={() => markKnown(entry, !known)}>{known ? '✓ I know it' : 'I know it'}</button>
      <button className={learning ? 'on' : ''} disabled={learning} onClick={() => learn(entry)}>{learning ? '✓ In review' : 'Learn it'}</button>
    </div>
  );
}

function Reading({ a, core }: { a: Analysis; core: Core }) {
  const e = a.entry;
  return (
    <section className="reading">
      <h3 className="ar" dir="rtl">{a.verb?.full ?? e.lemma}</h3>
      <p className="gloss">{e.gloss}</p>
      <ul>
        {a.prefixes.map((p) => <li key={p.ar}><b className="ar-in">{p.ar}</b> attached: {p.meaning}</li>)}
        {a.verb && <li>{TENSES[a.verb.tense]}, {a.verb.pronoun}. From <b className="ar-in">{e.lemma}</b></li>}
        {a.note && <li>{a.note}</li>}
        {a.suffix && <li><b className="ar-in">ـ{a.suffix.ar}</b> attached: {a.suffix.meaning}</li>}
        <li>{e.kind}{e.form && e.form !== '1' ? `, verb form ${e.form}` : ''}{e.plural ? <>, {e.kind === 'verb' ? 'present' : 'plural'} <b className="ar-in">{e.plural}</b></> : null}</li>
        {e.root && <li><a href={`#/words/root/${e.root}`}>Root <b className="ar-in">{e.root.split('').join(' ')}</b>: see the word family</a></li>}
        {core.verbs[e.lemma] && <li><a href={`#/words/verb/${e.lemma}`}>Conjugation table</a></li>}
      </ul>
      <EntryActions entry={e} />
    </section>
  );
}

function QuranWord({ p, core }: { p: Required<Picked>; core: Core }) {
  const s = useStore();
  const { data } = useLoad(() => loadSurah(s.lang, p.quran.surah), [s.lang, p.quran.surah]);
  if (!data) return <p>Loading…</p>;
  const words = data[p.quran.verse - 1][1];
  const word = words[p.quran.index];
  const { labels, why } = explain(words, p.quran.index);
  const stem = stemOf(word);
  const lemma = stem[2].split('|').find((t) => t.startsWith('LEM:'))?.slice(4) ?? '';
  const entry = core.lexicon.entries.find((e) => e.quran === lemma);
  const full = wordText(word);
  const where = `Quran ${p.quran.surah}:${p.quran.verse}`;
  return (
    <>
      <h2 className="ar big" dir="rtl">{full}</h2>
      {word[0] && <p className="gloss">{word[0]} <span className="dim">({word[1]})</span></p>}
      <div className="chips">{labels.map((l) => <span key={l} className="tag">{l}</span>)}</div>
      {why.length > 0 && (
        <>
          <h4>Why it looks like this</h4>
          {why.map((w) => <p key={w}>{w}</p>)}
          <p className="dim">The word tags come from the Quranic Arabic Corpus. The reason is worked out by simple rules, so ask if it seems off.</p>
        </>
      )}
      {entry && (
        <section className="reading">
          <h3 className="ar" dir="rtl">{entry.lemma}</h3>
          <p>{entry.gloss} · {entry.count} times in the Quran</p>
          <ul>
            {entry.root && <li><a href={`#/words/root/${entry.root}`}>Root <b className="ar-in">{entry.root.split('').join(' ')}</b>: see the word family</a></li>}
            {core.verbs[entry.lemma] && <li><a href={`#/words/verb/${entry.lemma}`}>Conjugation table</a></li>}
          </ul>
          <EntryActions entry={entry} />
        </section>
      )}
      <h4>Ask</h4>
      <Chat
        system={TEACHER}
        context={`I am reading ${where}: ${words.map(wordText).join(' ')}\nMy question is about the word ${full}.`}
        about={`${where} ${full}`}
        suggestions={['Why does this word have this ending?', 'Explain the grammar of the whole verse', 'What does the root add to the meaning?']}
      />
    </>
  );
}

export function WordSheet({ picked, core, onClose }: { picked: Picked; core: Core; onClose: () => void }) {
  if (picked.quran) {
    return (
      <Sheet onClose={onClose}>
        <QuranWord p={picked as Required<Picked>} core={core} />
      </Sheet>
    );
  }
  const readings = core.lexicon.analyze(picked.word);
  return (
    <Sheet onClose={onClose}>
      <h2 className="ar big" dir="rtl">{picked.word}</h2>
      {readings.length === 0 && <p>This word is not in the app’s word list yet. Ask below and Claude will explain it.</p>}
      {readings.length > 1 && <p className="dim">Without vowel marks a word can be read in more than one way. The most likely is first.</p>}
      {readings.map((a, i) => <Reading key={i} a={a} core={core} />)}
      <h4>Ask</h4>
      <Chat
        system={TEACHER}
        context={`I am reading this: ${picked.sentence}\nMy question is about the word ${picked.word}.`}
        about={picked.word}
        suggestions={['What does it mean here, and why is it built this way?', 'Explain the grammar of the whole sentence', 'Add all the vowel marks and explain them']}
      />
    </Sheet>
  );
}
