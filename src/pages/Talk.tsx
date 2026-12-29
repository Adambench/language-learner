import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { useState } from 'react';
import { TEACHER } from '../lib/helper.ts';
import { update, useStore } from '../lib/store.ts';
import { Chat } from '../components/Chat.tsx';
import type { Core } from '../lib/content.ts';
import { Practise } from './Practise.tsx';

const DIALECTS = ['Fusha', 'Moroccan Darija', 'Syrian', 'Saudi'];
const SCENES = [
  'Meeting someone for the first time',
  'At a café',
  'Asking the way',
  'Buying something at the market',
  'Visiting a family',
  'Talking about your day',
  'Discussing what you read this week',
];

function talkPrompt(dialect: string, scene: string) {
  return `You are helping one adult learner practise speaking Arabic. Play the other person in this scene: "${scene}". Speak ${dialect === 'Fusha' ? 'clear Modern Standard Arabic' : `everyday ${dialect} Arabic as people really speak it`}.
In every turn: first one or two short lines in Arabic script with vowel marks, then the same in Latin letters, then the English. If the learner's last line had a mistake, add one line starting "Fix:" with the better way to say it. Then wait for them.`;
}

export function Talk({ core, mode }: { core?: Core; mode?: string }) {
  const tab = mode === 'listen' || mode === 'write' ? mode : 'talk';
  return (
    <div className="page">
      <h1>Practise</h1>
      <div className="tabs">
        {[['talk', 'Conversation'], ['listen', 'Listening'], ['write', 'Writing']].map(([id, label]) => (
          <button key={id} className={tab === id ? 'on' : 'quiet'} onClick={() => (location.hash = `#/talk/${id}`)}>{label}</button>
        ))}
      </div>
      {tab === 'talk' ? <Conversation /> : core && <Practise key={tab} core={core} mode={tab} />}
    </div>
  );
}

function Conversation() {
  const s = useStore();
  const [scene, setScene] = useState<string | null>(null);
  const [last, setLast] = useState('');
  const [note, setNote] = useState('');

  async function speak() {
    const arabic = last.split('\n').filter((l) => /^[\s*_>"«(-]*[\u0621-\u064a]/.test(l)).join(' ').replace(/[*_>#]/g, '');
    if (!arabic) return;
    try {
      await TextToSpeech.speak({ text: arabic, lang: 'ar-SA', rate: 0.85 });
    } catch {
      setNote('Your phone has no Arabic voice. Install one in Android settings under Text-to-speech.');
    }
  }

  return (
    <>
      <p className="dim">Practise a conversation. To speak aloud, use the microphone on your keyboard with Arabic selected.</p>
      <div className="chips">
        {DIALECTS.map((d) => (
          <button key={d} className={'chip' + (s.dialect === d ? ' on' : '')} onClick={() => (update({ dialect: d }), setScene(null))}>{d}</button>
        ))}
      </div>
      {s.dialect !== 'Fusha' && <p className="dim">Claude can get small dialect details wrong. Check new phrases with a native speaker.</p>}
      {!scene ? (
        SCENES.map((x) => (
          <button key={x} className="item" onClick={() => (setScene(x), setLast(''))}>{x}</button>
        ))
      ) : (
        <>
          <div className="row">
            <b>{scene}</b>
            <button className="quiet" onClick={() => setScene(null)}>Change</button>
          </div>
          <Chat
            key={s.dialect + scene}
            system={`${TEACHER}\n\n${talkPrompt(s.dialect, scene)}`}
            context=""
            suggestions={['Start the conversation']}
            placeholder="اكتب ردك"
            onReply={setLast}
          />
          {last && <button className="quiet" onClick={speak}>🔊 Read the last Arabic aloud</button>}
          {note && <p className="note">{note}</p>}
        </>
      )}
    </>
  );
}
