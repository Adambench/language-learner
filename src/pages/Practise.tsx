// Listening (type what you hear) and writing (put an English sentence into Arabic).
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { useMemo, useState } from 'react';
import { strip } from '../lib/arabic.ts';
import { missed, words } from '../lib/compare.ts';
import type { Core } from '../lib/content.ts';
import { TEACHER } from '../lib/helper.ts';
import { ArLine } from '../components/Ar.tsx';
import { Chat } from '../components/Chat.tsx';

export function Practise({ core, mode }: { core: Core; mode: 'listen' | 'write' }) {
  const sentences = useMemo(() => core.samples.flatMap((t) => t.sentences.map(([ar, en]) => ({ ar, en, level: t.level }))), [core]);
  const [level, setLevel] = useState(1);
  const list = sentences.filter((x) => x.level === level);
  const [n, setN] = useState(0);
  const [typed, setTyped] = useState('');
  const [checked, setChecked] = useState(false);
  const [note, setNote] = useState('');
  const item = list[n % list.length];

  async function play(rate: number) {
    try {
      await TextToSpeech.speak({ text: item.ar, lang: 'ar-SA', rate });
      setNote('');
    } catch {
      setNote('Your phone has no Arabic voice. Install one in Android settings under Text-to-speech.');
    }
  }
  const go = (next: number) => (setN(next), setTyped(''), setChecked(false), setNote(''));
  const wrong = checked ? missed(item.ar, typed) : [];
  const right = checked && !wrong.some(Boolean) && words(typed).length === words(item.ar).length;

  return (
    <>
      <p className="dim">{mode === 'listen' ? 'Listen, then type what you heard. Vowel marks are not needed.' : 'Write this in Arabic. There is often more than one good answer.'}</p>
      <div className="chips">
        {[1, 2, 3].map((l) => (
          <button key={l} className={'chip' + (l === level ? ' on' : '')} onClick={() => (setLevel(l), go(0))}>Level {l}</button>
        ))}
      </div>
      {mode === 'listen' ? (
        <div className="row">
          <button onClick={() => play(0.9)}>▶ Play</button>
          <button className="quiet" onClick={() => play(0.5)}>Slowly</button>
        </div>
      ) : (
        <p className="gloss">{item.en}</p>
      )}
      {note && <p className="note">{note}</p>}
      <textarea value={typed} onChange={(e) => (setTyped(e.target.value), setChecked(false))} dir="rtl" lang="ar" rows={2} placeholder="اكتب هنا" />
      <div className="row">
        <button onClick={() => setChecked(true)}>{typed.trim() ? 'Check' : 'Show the answer'}</button>
        <button className="quiet" onClick={() => go((n + 1) % list.length)}>Next sentence</button>
      </div>
      {checked && (
        <div className="reading">
          {mode === 'listen' ? (
            <>
              {right && <p className="good">You got every word.</p>}
              <p className="ar diff" dir="rtl">
                {item.ar.split(/\s+/).map((w, i) => (
                  <span key={i}><span className={typed.trim() && wrong[i] && strip(w) ? 'miss' : ''}>{w}</span> </span>
                ))}
              </p>
              <p className="en">{item.en}</p>
            </>
          ) : (
            <>
              <p className="dim">One way to say it:</p>
              <ArLine text={item.ar} />
              {typed.trim() && (
                <Chat
                  key={`${level}/${n}/${typed}`}
                  system={TEACHER}
                  context={`I had to write this in Arabic: "${item.en}"\nA model answer is: ${item.ar}\nI wrote: ${typed}`}
                  suggestions={['Correct my sentence and explain each mistake']}
                />
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}
