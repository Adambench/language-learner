import { useMemo, useState } from 'react';
import { strip } from '../lib/arabic.ts';
import { loadSurah, useLoad, type Core } from '../lib/content.ts';
import { wordText } from '../lib/grammar.ts';
import { PRONOUNS, TENSES, type Entry } from '../lib/lexicon.ts';
import { dueCards, grade, isKnown, learn, markKnown, Rating, useStore, wordKey, type State } from '../lib/store.ts';
import { ArLine } from '../components/Ar.tsx';
import { EntryActions } from '../components/WordSheet.tsx';

function byKey(core: Core) {
  return new Map(core.lexicon.entries.map((e) => [wordKey(e), e]));
}

/** Share of all Quran words whose dictionary word is known. */
export function coverage(core: Core, s: State): number {
  const n = core.lexicon.entries.reduce((sum, e) => sum + (isKnown(s, e) ? e.count : 0), 0);
  return Math.round((100 * n) / core.quranWords);
}

/** A real line that uses the word, so it is never learned on its own. */
function Example({ entry, show }: { entry: Entry; show: boolean }) {
  const s = useStore();
  const ref = entry.refs[0];
  const { data } = useLoad(async () => (ref ? await loadSurah(s.lang, ref[0]) : null), [s.lang, entry.lemma]);
  if (!ref || !data) return null;
  const [translation, words] = data[ref[1] - 1];
  return (
    <div className="example">
      <p className="ar" dir="rtl">
        {words.map((w, i) => (
          <span key={i} className={i === ref[2] - 1 ? 'hit' : ''}>{s.vowels ? wordText(w) : strip(wordText(w))} </span>
        ))}
      </p>
      {show && <p className="en">{translation} <span className="dim">({ref[0]}:{ref[1]})</span></p>}
    </div>
  );
}

function Answer({ entry, core }: { entry: Entry; core: Core }) {
  return (
    <>
      <h2 className="ar" dir="rtl">{entry.lemma}</h2>
      <p className="gloss">{entry.gloss}</p>
      <p className="dim">
        {entry.kind}
        {entry.plural && <> · {entry.kind === 'verb' ? 'present' : 'plural'} <b className="ar-in">{entry.plural}</b></>}
        {entry.root && <> · <a href={`#/words/root/${entry.root}`}>root <b className="ar-in">{entry.root.split('').join(' ')}</b></a></>}
        {core.verbs[entry.lemma] && <> · <a href={`#/words/verb/${entry.lemma}`}>table</a></>}
      </p>
    </>
  );
}

function Review({ core }: { core: Core }) {
  const s = useStore();
  const [shown, setShown] = useState(false);
  const map = useMemo(() => byKey(core), [core]);
  const due = dueCards(s).filter((k) => map.has(k));
  const entry = due.length ? map.get(due[0])! : null;
  if (!entry) {
    return (
      <>
        <h1>Review</h1>
        <p>Nothing is due. Add words while you read, or sort words you know.</p>
        <a className="button" href="#/words/sort">Sort words</a>
      </>
    );
  }
  const rate = (r: Parameters<typeof grade>[1]) => (grade(due[0], r), setShown(false));
  return (
    <>
      <h1>Review <span className="dim">{due.length} left</span></h1>
      <div className="flash">
        <p className="ar big" dir="rtl">{s.vowels ? entry.lemma : strip(entry.lemma)}</p>
        <Example key={entry.lemma} entry={entry} show={shown} />
        {shown && <Answer entry={entry} core={core} />}
      </div>
      {!shown ? (
        <button onClick={() => setShown(true)}>Show the meaning</button>
      ) : (
        <div className="row grades">
          <button onClick={() => rate(Rating.Again)}>Forgot</button>
          <button onClick={() => rate(Rating.Hard)}>Hard</button>
          <button onClick={() => rate(Rating.Good)}>Good</button>
          <button onClick={() => rate(Rating.Easy)}>Easy</button>
        </div>
      )}
      <button className="quiet" onClick={() => (markKnown(entry), setShown(false))}>I know this for good, stop showing it</button>
    </>
  );
}

/** Go through words quickly and say which ones are already known. */
function Sort({ core }: { core: Core }) {
  const s = useStore();
  const [topic, setTopic] = useState('');
  const [shown, setShown] = useState(false);
  const [skipped, setSkipped] = useState<string[]>([]);
  const topics = useMemo(() => [...new Set(core.vocab.map((v) => v.topic))], [core]);
  const order = useMemo(
    () =>
      topic
        ? core.lexicon.entries.filter((e) => e.topic === topic)
        : core.lexicon.entries.filter((e) => e.count > 0).sort((a, b) => b.count - a.count),
    [core, topic],
  );
  const entry = order.find((e) => !isKnown(s, e) && !s.cards[wordKey(e)] && !skipped.includes(wordKey(e)));
  const done = () => setShown(false);
  return (
    <>
      <h1>Sort words</h1>
      <p className="dim">You can now recognise about {coverage(core, s)}% of the words in the Quran.</p>
      <select value={topic} onChange={(e) => (setTopic(e.target.value), done())}>
        <option value="">Most common words first</option>
        {topics.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      {!entry ? (
        <p>You have sorted every word in this list.</p>
      ) : (
        <>
          <div className="flash">
            <p className="ar big" dir="rtl">{s.vowels ? entry.lemma : strip(entry.lemma)}</p>
            {entry.count > 0 && <p className="dim">{entry.count} times in the Quran</p>}
            <Example key={entry.lemma} entry={entry} show={shown} />
            {shown && <Answer entry={entry} core={core} />}
          </div>
          <div className="row grades">
            <button onClick={() => (markKnown(entry), done())}>I know it</button>
            <button onClick={() => (learn(entry), done())}>Learn it</button>
          </div>
          <div className="row">
            <button className="quiet" onClick={() => setShown(!shown)}>{shown ? 'Hide meaning' : 'Check meaning'}</button>
            <button className="quiet" onClick={() => (setSkipped([...skipped, wordKey(entry)]), done())}>Later</button>
          </div>
        </>
      )}
    </>
  );
}

function Root({ core, root }: { core: Core; root: string }) {
  const family = core.lexicon.entries.filter((e) => e.root === root).sort((a, b) => b.count - a.count);
  return (
    <>
      <h1>Root <span className="ar-in">{root.split('').join(' ')}</span></h1>
      <p className="dim">{family.length} words share these letters.</p>
      {family.map((e) => (
        <section key={e.lemma + e.kind} className="reading">
          <Answer entry={e} core={core} />
          {e.count > 0 && <p className="dim">{e.count} times in the Quran</p>}
          <EntryActions entry={e} />
        </section>
      ))}
    </>
  );
}

function Roots({ core }: { core: Core }) {
  const [q, setQ] = useState('');
  const roots = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of core.lexicon.entries) if (e.root) m.set(e.root, (m.get(e.root) ?? 0) + e.count);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [core]);
  const clean = strip(q).replace(/\s/g, '');
  const found = (q ? roots.filter(([r]) => r.startsWith(clean)) : roots).slice(0, 150);
  return (
    <>
      <h1>Roots</h1>
      <input value={q} onChange={(e) => setQ(e.target.value)} dir="rtl" placeholder="ابحث عن جذر" />
      <div className="chips rtl">
        {found.map(([r]) => <a key={r} className="chip ar-in" href={`#/words/root/${r}`}>{r.split('').join(' ')}</a>)}
      </div>
    </>
  );
}

function VerbPage({ core, lemma }: { core: Core; lemma: string }) {
  const v = core.verbs[lemma];
  if (!v) return <p>No table for this verb yet.</p>;
  return (
    <>
      <h1 className="ar" dir="rtl">{lemma}</h1>
      <p className="dim">Root <a href={`#/words/root/${v.r}`}>{v.r.split('').join(' ')}</a>{v.f && ` · form ${v.f}`}. These tables are made by the Qutrub program, so a rare form can be wrong.</p>
      {Object.entries(v.t).map(([tense, row]) => (
        <section key={tense}>
          <h3>{TENSES[tense]}</h3>
          <table className="conj">
            <tbody>
              {row.map((form, i) =>
                // The two dual rows are often identical; show the second only when it differs.
                !form || (i === 3 && form === row[2]) ? null : (
                  <tr key={i}>
                    <td className="ar-in">{PRONOUNS[i]}</td>
                    <td><ArLine text={form} /></td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </section>
      ))}
    </>
  );
}

export function Words({ core, path }: { core: Core; path: string[] }) {
  const s = useStore();
  const [view, arg] = path;
  let body: React.ReactNode = null;
  if (view === 'review') body = <Review core={core} />;
  else if (view === 'sort') body = <Sort core={core} />;
  else if (view === 'roots') body = <Roots core={core} />;
  else if (view === 'root' && arg) body = <Root key={arg} core={core} root={arg} />;
  else if (view === 'verb' && arg) body = <VerbPage core={core} lemma={arg} />;
  if (body) {
    return (
      <div className="page">
        <a className="back" href="#/words">‹ Words</a>
        {body}
      </div>
    );
  }
  const due = dueCards(s).length;
  return (
    <div className="page">
      <h1>Words</h1>
      <div className="stat">
        <b>{coverage(core, s)}%</b>
        <span>of the words in the Quran are words you marked as known</span>
      </div>
      <a className="item" href="#/words/review"><span>Review<span className="dim block">Words you are learning: {Object.keys(s.cards).length}</span></span><span>{due ? `${due} due` : ''}</span></a>
      <a className="item" href="#/words/sort"><span>Sort words<span className="dim block">Mark what you know and skip it for good</span></span></a>
      <a className="item" href="#/words/roots"><span>Roots and word families<span className="dim block">Three letters, many words</span></span></a>
    </div>
  );
}
