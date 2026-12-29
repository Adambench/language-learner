import { useContext, useEffect, useState } from 'react';
import { strip } from '../lib/arabic.ts';
import { loadBook, loadHadith, loadSurah, loadTafsir, useLoad, type Core, type Verse } from '../lib/content.ts';
import { BOOKS } from '../lib/sources.ts';
import { wordText } from '../lib/grammar.ts';
import { TEACHER } from '../lib/helper.ts';
import { getState, update, useStore } from '../lib/store.ts';
import { ArLine, PickContext } from '../components/Ar.tsx';
import { Chat } from '../components/Chat.tsx';
import { Sheet } from '../components/Sheet.tsx';

const TAFSIRS = [
  { id: 'muyassar', title: 'Tafsir al-Muyassar', ar: 'التفسير الميسر', about: 'Short and in clear modern Arabic. Start here.' },
  { id: 'jalalayn', title: 'Tafsir al-Jalalayn', ar: 'تفسير الجلالين', about: 'Classic and very dense, with grammar notes.' },
];
const HADITH = [
  { id: 'nawawi', title: 'Forty Hadith of al-Nawawi', ar: 'الأربعون النووية' },
  { id: 'qudsi', title: 'Forty Hadith Qudsi', ar: 'الأحاديث القدسية' },
  { id: 'bukhari', title: 'Sahih al-Bukhari', ar: 'صحيح البخاري' },
  { id: 'muslim', title: 'Sahih Muslim', ar: 'صحيح مسلم' },
];

function Toolbar() {
  const s = useStore();
  return (
    <div className="toolbar">
      <button className={s.vowels ? 'on' : ''} onClick={() => update({ vowels: !s.vowels })}>Vowel marks</button>
      <button className={s.translation ? 'on' : ''} onClick={() => update({ translation: !s.translation })}>English</button>
      <button onClick={() => update({ size: Math.max(20, s.size - 2) })}>A−</button>
      <button onClick={() => update({ size: Math.min(44, s.size + 2) })}>A+</button>
    </div>
  );
}

/** One sentence or paragraph, with its English and an ask button. */
function Passage({ ar, en, label }: { ar: string; en?: string; label: string }) {
  const s = useStore();
  const [show, setShow] = useState(false);
  const [asking, setAsking] = useState(false);
  return (
    <div className="passage">
      {ar.split(/\n+/).map((line, i) => <ArLine key={i} text={line} vowels={s.vowels} />)}
      {en && (s.translation || show) && <p className="en">{en}</p>}
      <div className="row small">
        {en && !s.translation && <button className="quiet" onClick={() => setShow(!show)}>English</button>}
        <button className="quiet" onClick={() => setAsking(true)}>Ask</button>
      </div>
      {asking && (
        <Sheet onClose={() => setAsking(false)}>
          <ArLine text={ar} />
          <Chat
            system={TEACHER}
            context={`I am reading this (${label}):\n${ar}`}
            about={label}
            suggestions={['Explain the grammar of this', 'Why is it written in this order?', 'Add all the vowel marks', 'Say it again in easier Arabic']}
          />
        </Sheet>
      )}
    </div>
  );
}

/** Shows a long list a page at a time and remembers where the reader was. */
function Paged<T>({ place, items, render, size = 10, numberOf }: {
  place: string;
  items: T[];
  render: (item: T, index: number) => React.ReactNode;
  size?: number;
  /** For long numbered books: the number people quote, used by the jump box. */
  numberOf?: (item: T) => number;
}) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const [page, setPage] = useState(() => Math.min(getState().place[place] ?? 0, pages - 1));
  function go(p: number) {
    setPage(p);
    update((s) => ({ place: { ...s.place, [place]: p } }));
    window.scrollTo(0, 0);
  }
  const nav = pages > 1 && (
    <div className="pager">
      <button className="quiet" disabled={page === 0} onClick={() => go(page - 1)}>‹ Back</button>
      {numberOf && pages > 300 ? (
        <label className="jump">
          No.
          <input type="number" min={1} key={page} defaultValue={numberOf(items[page * size])}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            onBlur={(e) => {
              const n = Number(e.target.value);
              const found = items.findIndex((it) => numberOf(it) >= n);
              const to = Math.floor((found < 0 ? items.length - 1 : found) / size);
              if (n > 0 && to !== page) go(to);
            }} />
          of {numberOf(items[items.length - 1])}
        </label>
      ) : (
        <select value={page} onChange={(e) => go(Number(e.target.value))}>
          {Array.from({ length: pages }, (_, i) => (
            <option key={i} value={i}>{i * size + 1}–{Math.min(items.length, (i + 1) * size)} of {items.length}</option>
          ))}
        </select>
      )}
      <button className="quiet" disabled={page === pages - 1} onClick={() => go(page + 1)}>Next ›</button>
    </div>
  );
  return (
    <>
      {nav}
      {items.slice(page * size, (page + 1) * size).map((it, i) => render(it, page * size + i))}
      {nav}
    </>
  );
}

function VerseBlock({ surah, n, verse }: { surah: number; n: number; verse: Verse }) {
  const s = useStore();
  const pick = useContext(PickContext);
  const [open, setOpen] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [translation, words] = verse;
  const tafsir = useLoad(async () => (open ? ((await loadTafsir(s.lang, open, surah))[n - 1] ?? '') : ''), [s.lang, surah, n, open]);
  const sentence = words.map(wordText).join(' ');
  return (
    <div className="passage">
      <p className="ar quran" dir="rtl" lang="ar">
        {words.map((w, index) => (
          <span key={index}>
            <span className="w" onClick={() => pick({ word: wordText(w), sentence, quran: { surah, verse: n, index } })}>
              {s.vowels ? wordText(w) : strip(wordText(w))}
            </span>{' '}
          </span>
        ))}
        <span className="num">{n}</span>
      </p>
      {(s.translation || show) && <p className="en">{translation || 'The English needs the internet the first time.'}</p>}
      <div className="row small">
        {!s.translation && <button className="quiet" onClick={() => setShow(!show)}>English</button>}
        {TAFSIRS.map((t) => (
          <button key={t.id} className={open === t.id ? 'on' : 'quiet'} onClick={() => setOpen(open === t.id ? null : t.id)}>
            {t.title.replace('Tafsir ', '')}
          </button>
        ))}
      </div>
      {open && tafsir.error && <p className="bad">{tafsir.error}</p>}
      {open && !tafsir.error && tafsir.data === undefined && <p className="dim">Downloading…</p>}
      {open && tafsir.data !== undefined && (
        <div className="tafsir">
          {tafsir.data ? <Passage ar={tafsir.data} label={`tafsir of Quran ${surah}:${n}`} /> : <p className="dim">This book has no separate note for this verse.</p>}
        </div>
      )}
    </div>
  );
}

function SurahPage({ core, n }: { core: Core; n: number }) {
  const s = useStore();
  const { data, error } = useLoad(() => loadSurah(s.lang, n), [s.lang, n]);
  const meta = core.surahs[n - 1];
  return (
    <>
      <h1>{meta.en} <span className="ar-in">{meta.ar}</span></h1>
      {error && <p className="bad">{error}</p>}
      {data && <Paged place={`quran/${n}`} items={data} render={(v, i) => <VerseBlock key={i} surah={n} n={i + 1} verse={v} />} />}
    </>
  );
}

function TafsirPage({ core, book, n }: { core: Core; book: string; n: number }) {
  const s = useStore();
  const { data, error } = useLoad(() => Promise.all([loadTafsir(s.lang, book, n), loadSurah(s.lang, n)]), [s.lang, book, n]);
  const meta = core.surahs[n - 1];
  const info = TAFSIRS.find((t) => t.id === book)!;
  return (
    <>
      <h1>{info.title}: {meta.en}</h1>
      {error && <p className="bad">{error}</p>}
      {!data && !error && <p className="dim">Downloading…</p>}
      {data && (
        <Paged
          place={`${book}/${n}`}
          items={data[1]}
          size={5}
          render={(verse, i) => (
            <div key={i}>
              <p className="ar verse-head" dir="rtl">﴿{verse[1].map(wordText).join(' ')}﴾ {i + 1}</p>
              {data[0][i] && <Passage ar={data[0][i]} en={verse[0]} label={`${info.title} on Quran ${n}:${i + 1}`} />}
            </div>
          )}
        />
      )}
    </>
  );
}

function HadithPage({ book }: { book: string }) {
  const s = useStore();
  const { data, error } = useLoad(() => loadHadith(s.lang, book), [s.lang, book]);
  const info = HADITH.find((b) => b.id === book)!;
  return (
    <>
      <h1>{info.title}</h1>
      {error && <p className="bad">{error}</p>}
      {!data && !error && <p className="dim">Downloading…</p>}
      {data && (
        <Paged
          place={book}
          items={data}
          size={1}
          numberOf={(h) => h.n}
          render={(h) => (
            <div key={h.n}>
              <h3>Hadith {h.n}</h3>
              <Passage ar={h.ar} en={h.en} label={`${info.title} ${h.n}`} />
            </div>
          )}
        />
      )}
    </>
  );
}

function BookPage({ book }: { book: string }) {
  const info = BOOKS.find((b) => b.id === book)!;
  const { data, error } = useLoad(() => loadBook(book), [book]);
  const [chapter, setChapter] = useState(() => getState().place[`book/${book}`] ?? 0);
  const current = data?.[Math.min(chapter, data.length - 1)];
  function go(n: number) {
    setChapter(n);
    update((s) => ({ place: { ...s.place, [`book/${book}`]: n } }));
    window.scrollTo(0, 0);
  }
  return (
    <>
      <h1>{info.title}</h1>
      {error && <p className="bad">{error}</p>}
      {!data && !error && <p className="dim">Downloading…</p>}
      {data && current && (
        <>
          <select value={Math.min(chapter, data.length - 1)} onChange={(e) => go(Number(e.target.value))} dir="rtl">
            {data.map((c, i) => <option key={i} value={i}>{c.title.slice(0, 80)}</option>)}
          </select>
          <ArLine text={current.title} className="verse-head" />
          <Paged key={chapter} place={`book/${book}/${chapter}`} items={current.paragraphs} size={5}
            render={(p, i) => <Passage key={i} ar={p} label={`${info.title}, ${current.title}`} />} />
          {chapter < data.length - 1 && <button className="quiet" onClick={() => go(chapter + 1)}>Next chapter ›</button>}
        </>
      )}
    </>
  );
}

function AddText() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  function save() {
    const id = String(Date.now());
    update((s) => ({ texts: [{ id, title: title.trim() || body.trim().slice(0, 30), body: body.trim(), added: Date.now() }, ...s.texts] }));
    location.hash = `#/read/mine/${id}`;
  }
  return (
    <>
      <h1>Add your own text</h1>
      <p className="dim">Paste any Arabic: a page of a book, a message, an article.</p>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Name (optional)" />
      <textarea value={body} onChange={(e) => setBody(e.target.value)} dir="rtl" rows={10} placeholder="الصق النص هنا" />
      <input type="file" accept=".txt,text/plain" onChange={async (e) => {
        const file = e.target.files?.[0];
        if (file) {
          setTitle(file.name.replace(/\.txt$/i, ''));
          setBody(await file.text());
        }
      }} />
      <button disabled={!body.trim()} onClick={save}>Save and read</button>
    </>
  );
}

function SurahList({ core, base, title }: { core: Core; base: string; title: string }) {
  const [q, setQ] = useState('');
  return (
    <>
      <h1>{title}</h1>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or number" />
      {core.surahs
        .filter((s) => !q || `${s.n} ${s.en} ${s.ar}`.toLowerCase().includes(q.toLowerCase()))
        .map((s) => (
          <a key={s.n} className="item" href={`${base}/${s.n}`}>
            <span>{s.n}. {s.en}</span>
            <span className="ar-in">{s.ar}</span>
          </a>
        ))}
    </>
  );
}

export function Read({ core, path }: { core: Core; path: string[] }) {
  const s = useStore();
  const [kind, id, sub] = path;
  useEffect(() => {
    window.scrollTo(0, 0); // newer WebViews return a promise here, which React must not see
  }, [path.join('/')]);
  let body: React.ReactNode = null;
  if (kind === 'quran') body = id ? <SurahPage key={id} core={core} n={Number(id)} /> : <SurahList core={core} base="#/read/quran" title="Quran" />;
  else if (kind === 'tafsir' && id) {
    body = sub ? <TafsirPage key={id + sub} core={core} book={id} n={Number(sub)} /> : <SurahList core={core} base={`#/read/tafsir/${id}`} title={TAFSIRS.find((t) => t.id === id)!.title} />;
  } else if (kind === 'hadith' && id) body = <HadithPage key={id} book={id} />;
  else if (kind === 'book' && id) body = <BookPage key={id} book={id} />;
  else if (kind === 'sample') {
    const t = core.samples.find((x) => x.id === id);
    if (t) body = (
      <>
        <h1>{t.title}</h1>
        <ArLine text={t.titleAr} vowels={s.vowels} />
        {t.sentences.map(([ar, en], i) => <Passage key={i} ar={ar} en={en} label={t.title} />)}
      </>
    );
  } else if (kind === 'add') body = <AddText />;
  else if (kind === 'mine') {
    const t = s.texts.find((x) => x.id === id);
    if (t) {
      const parts = t.body.split(/\n+|(?<=[.؟!۔])\s+/).filter((x) => x.trim());
      body = (
        <>
          <h1 dir="auto">{t.title}</h1>
          <Paged place={`mine/${t.id}`} items={parts} render={(p, i) => <Passage key={i} ar={p} label={t.title} />} />
          <button className="quiet" onClick={() => {
            if (!confirm('Delete this text from the app?')) return;
            update((st) => ({ texts: st.texts.filter((x) => x.id !== t.id) }));
            location.hash = '#/read';
          }}>Delete this text</button>
        </>
      );
    }
  }
  if (body) {
    return (
      <div className="page">
        <a className="back" href="#/read">‹ Library</a>
        {kind !== 'add' && id && (kind !== 'tafsir' || sub) && <Toolbar />}
        {body}
      </div>
    );
  }
  const card = (href: string, title: string, ar: string, about?: string) => (
    <a key={href} className="item" href={href}>
      <span>{title}{about && <span className="dim block">{about}</span>}</span>
      <span className="ar-in">{ar}</span>
    </a>
  );
  return (
    <div className="page">
      <h1>Read</h1>
      <a className="card next" href="#/read/add"><b>+ Add your own text or book</b><span className="dim">Paste it or open a .txt file</span></a>
      {s.texts.map((t) => card(`#/read/mine/${t.id}`, t.title, ''))}
      <h2>Practice texts</h2>
      {core.samples.map((t) => card(`#/read/sample/${t.id}`, t.title, t.titleAr, `Level ${t.level}`))}
      <h2>Quran and explanations</h2>
      {card('#/read/quran', 'Quran, word by word', 'القرآن', 'Tap a word to see its root and grammar')}
      {TAFSIRS.map((t) => card(`#/read/tafsir/${t.id}`, t.title, t.ar, t.about))}
      <h2>Classical books</h2>
      {BOOKS.map((b) => card(`#/read/book/${b.id}`, b.title, b.ar, b.about))}
      <h2>Hadith collections</h2>
      {HADITH.map((b) => card(`#/read/hadith/${b.id}`, b.title, b.ar))}
    </div>
  );
}
