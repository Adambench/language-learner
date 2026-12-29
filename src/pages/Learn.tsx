import { marked } from 'marked';
import { useEffect, useState } from 'react';
import { strip } from '../lib/arabic.ts';
import type { Core } from '../lib/content.ts';
import type { Lesson, Question, Unit } from '../lib/course.ts';
import { TEACHER } from '../lib/helper.ts';
import { update, useStore } from '../lib/store.ts';
import { Chat } from '../components/Chat.tsx';

function mark(ids: string[], value: 'done' | 'skipped' | null) {
  update((s) => {
    const lessons = { ...s.lessons };
    for (const id of ids) {
      if (value) lessons[id] = value;
      else delete lessons[id];
    }
    return { lessons };
  });
}

// Same seed, same order, so options do not jump around while answering.
const shuffle = (list: string[], seed: string) =>
  [...list].sort((a, b) => hash(seed + a) - hash(seed + b));
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const simple = (s: string) => strip(s).replace(/\s+/g, ' ').trim();
/** Typed answers may leave out vowel marks, but not get them wrong. */
const typedOk = (typed: string, answer: string) =>
  simple(typed) === simple(answer) && (typed.trim() === strip(typed.trim()) || typed.normalize('NFC').length >= answer.length - 4);

/** English sentences stay left to right even when they start with an Arabic word. */
const direction = (t: string) => (/[a-z]{2}/i.test(t) ? 'ltr' : 'rtl');

function Quiz({ question, onResult }: { question: Question; onResult?: (ok: boolean) => void }) {
  const [given, setGiven] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const ok = given !== null && (question.type === 'choice' ? given === question.answer : typedOk(given, question.answer));
  function answer(a: string) {
    if (given !== null) return;
    setGiven(a);
    onResult?.(question.type === 'choice' ? a === question.answer : typedOk(a, question.answer));
  }
  return (
    <div className="quiz">
      <p dir={direction(question.q)}><b>{question.q}</b></p>
      {question.type === 'choice' ? (
        shuffle(question.options, question.q).map((o) => (
          <button
            key={o}
            dir={direction(o)}
            className={'option' + (given === null ? '' : o === question.answer ? ' right' : o === given ? ' wrong' : '')}
            onClick={() => answer(o)}
          >
            {o}
          </button>
        ))
      ) : (
        <form onSubmit={(e) => (e.preventDefault(), typed.trim() && answer(typed))}>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} dir="rtl" lang="ar" placeholder="اكتب هنا" disabled={given !== null} />
          <button disabled={given !== null || !typed.trim()}>Check</button>
        </form>
      )}
      {given !== null && (
        <p className={ok ? 'good' : 'bad'} dir="ltr">
          {ok ? 'Right.' : `The answer is ${question.answer}.`} {question.why}
        </p>
      )}
    </div>
  );
}

function TestOut({ unit, onClose }: { unit: Unit; onClose: () => void }) {
  // One or two questions from each lesson. Lessons answered fully right are marked as known.
  const items = unit.lessons.flatMap((l) => l.questions.slice(0, 2).map((q) => ({ lesson: l.id, q })));
  const [i, setI] = useState(0);
  const [results, setResults] = useState<boolean[]>([]);
  if (i >= items.length) {
    const passed = unit.lessons.filter((l) => items.every((it, n) => it.lesson !== l.id || results[n]));
    const failed = unit.lessons.filter((l) => !passed.includes(l));
    return (
      <div className="page">
        <h1>{results.filter(Boolean).length} of {items.length} right</h1>
        {passed.length > 0 && <p>Skipped as known: {passed.map((l) => l.title).join(', ')}.</p>}
        {failed.length > 0 && <p>Worth reading: {failed.map((l) => l.title).join(', ')}.</p>}
        <button onClick={() => (mark(passed.map((l) => l.id), 'skipped'), onClose())}>Done</button>
      </div>
    );
  }
  return (
    <div className="page">
      <p className="dim">Question {i + 1} of {items.length} · {unit.title}</p>
      <Quiz key={i} question={items[i].q} onResult={(ok) => setResults((r) => [...r, ok])} />
      <div className="row">
        <button disabled={results.length <= i} onClick={() => setI(i + 1)}>Next</button>
        <button className="quiet" onClick={onClose}>Stop</button>
      </div>
    </div>
  );
}

function LessonPage({ lesson, next, back }: { lesson: Lesson; next?: Lesson; back: string }) {
  const s = useStore();
  const status = s.lessons[lesson.id];
  return (
    <div className="page lesson">
      <a href={back} className="back">‹ All lessons</a>
      <h1>{lesson.title}</h1>
      <div className="md" dangerouslySetInnerHTML={{ __html: marked.parse(lesson.body, { async: false }) as string }} />
      {lesson.questions.length > 0 && <h2>Check that you can use it</h2>}
      {lesson.questions.map((q) => <Quiz key={lesson.id + q.q} question={q} />)}
      <div className="row">
        <button onClick={() => (mark([lesson.id], 'done'), (location.hash = next ? `#/learn/${next.id}` : back))}>
          {next ? 'Done, next lesson' : 'Done'}
        </button>
        {status && <button className="quiet" onClick={() => mark([lesson.id], null)}>Mark as not done</button>}
      </div>
      <h2>Ask about this lesson</h2>
      <Chat
        key={lesson.id}
        system={TEACHER}
        context={`I am studying a lesson called "${lesson.title}":\n${lesson.body}`}
        about={lesson.title}
        suggestions={['Explain it more simply', 'Give me three examples from the Quran', 'Give me a harder test']}
      />
    </div>
  );
}

export function Learn({ core, id }: { core: Core; id?: string }) {
  const s = useStore();
  const [testing, setTesting] = useState<Unit | null>(null);
  // Changing course ends a test from the other one.
  useEffect(() => setTesting(null), [id]);
  const lessonsOf = (units: Unit[]) => units.flatMap((u) => u.lessons);
  const moroccan = id === 'darija' || !!id?.startsWith('ma-');
  const units = moroccan ? core.darija : core.units;
  const all = lessonsOf(units);
  if (testing) return <TestOut unit={testing} onClose={() => setTesting(null)} />;
  const index = all.findIndex((l) => l.id === id);
  if (index >= 0) return <LessonPage key={id} lesson={all[index]} next={all[index + 1]} back={moroccan ? '#/learn/darija' : '#/learn'} />;
  const next = all.find((l) => !s.lessons[l.id]);
  // Each part keeps its own colour, and "Next up" wears the colour of its part.
  const colour = (i: number) => `hue-${i % 10}`;
  const nextAt = units.findIndex((u) => u.lessons.some((l) => l === next));
  return (
    <div className="page">
      <h1>Learn</h1>
      <div className="switch">
        <button className={moroccan ? '' : 'on'} aria-pressed={!moroccan} onClick={() => (location.hash = '#/learn')}>Reading Arabic</button>
        <button className={moroccan ? 'on' : ''} aria-pressed={moroccan} onClick={() => (location.hash = '#/learn/darija')}>Speaking Moroccan</button>
      </div>
      {moroccan && <p className="dim">Darija changes from city to city. Claude wrote these lessons, so check new phrases with a Moroccan.</p>}
      {next && (
        <a className={`next-up ${colour(nextAt)}`} href={`#/learn/${next.id}`}>
          <span>
            <small>Next up · {units[nextAt].title}</small>
            <b>{next.title}</b>
          </span>
          <span className="go" aria-hidden="true">›</span>
        </a>
      )}
      <p className="dim">Every lesson is open. Skip what you already know.</p>
      {units.map((u, n) => {
        const finished = u.lessons.filter((l) => s.lessons[l.id]).length;
        return (
          <section key={u.id} className={`unit ${colour(n)}`}>
            <header>
              <small>Part {n + 1} of {units.length}</small>
              <h2>{u.title}</h2>
              <p>{u.about}</p>
              <div className="progress">
                <span className="bar"><i style={{ width: `${(finished / u.lessons.length) * 100}%` }} /></span>
                <small>{finished} of {u.lessons.length} lessons</small>
              </div>
              <div className="row">
                <button onClick={() => setTesting(u)}>Test out</button>
                <button onClick={() => mark(u.lessons.filter((l) => !s.lessons[l.id]).map((l) => l.id), 'skipped')}>I know all of this</button>
              </div>
            </header>
            <ol>
              {u.lessons.map((l, i) => {
                const status = s.lessons[l.id];
                return (
                  <li key={l.id}>
                    <a className={status ?? (l === next ? 'here' : '')} href={`#/learn/${l.id}`}>
                      <span className="dot" aria-hidden="true">{status ? '✓' : i + 1}</span>
                      <span className="name">{l.title}</span>
                      {(status || l === next) && (
                        <span className="pill">{status === 'done' ? 'Done' : status === 'skipped' ? 'Skipped' : 'Next'}</span>
                      )}
                    </a>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
