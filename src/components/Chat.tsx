import { marked } from 'marked';
import { useEffect, useRef, useState } from 'react';
import { ask, hasHelper, shareToClaude, type Turn } from '../lib/helper.ts';
import { getState, update } from '../lib/store.ts';

// The answer is model text: escape any HTML in it before turning Markdown into HTML.
export const markdown = (s: string) => ({
  __html: marked.parse(s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), { async: false }) as string,
});

type Props = {
  system: string;
  /** Text added in front of the first question, such as the sentence being read. */
  context: string;
  about?: string;
  suggestions?: string[];
  placeholder?: string;
  onReply?: (text: string) => void;
};

export function Chat({ system, context, about, suggestions = [], placeholder = 'Ask about this…', onReply }: Props) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  async function send(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    const first = turns.length === 0 && context ? `${context}\n\n${q}` : q;
    if (!hasHelper()) {
      setNote(await shareToClaude(`${system}\n\n${first}`));
      return;
    }
    const history: Turn[] = [...turns, { role: 'user', content: first }];
    setTurns([...history, { role: 'assistant', content: '' }]);
    setDraft('');
    setNote('');
    setBusy(true);
    abort.current = new AbortController();
    try {
      const answer = await ask(system, history, (all) => setTurns([...history, { role: 'assistant', content: all }]), abort.current.signal);
      onReply?.(answer);
      if (about) update({ notes: [{ q, a: answer, about, at: Date.now() }, ...getState().notes].slice(0, 200) });
    } catch (e) {
      setTurns(turns);
      setDraft(q);
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="chat">
      {turns.map((t, i) =>
        t.role === 'user' ? (
          <p key={i} className="me" dir="auto">{i === 0 && context ? t.content.slice(context.length).trim() : t.content}</p>
        ) : (
          <div key={i} className="them" dir="auto" dangerouslySetInnerHTML={markdown(t.content || '…')} />
        ),
      )}
      {turns.length === 0 && (
        <div className="chips">
          {suggestions.map((s) => (
            <button key={s} className="chip" onClick={() => send(s)}>{s}</button>
          ))}
        </div>
      )}
      <form onSubmit={(e) => (e.preventDefault(), void send(draft))}>
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder} dir="auto" />
        <button disabled={busy || !draft.trim()}>{busy ? '…' : hasHelper() ? 'Ask' : 'Send to Claude'}</button>
      </form>
      {note && <p className="note">{note}</p>}
      {!hasHelper() && <p className="hint">Answers inside the app need your computer set up in Settings. Until then, the question opens in your Claude app.</p>}
    </div>
  );
}
