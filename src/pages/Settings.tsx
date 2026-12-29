import { useState } from 'react';
import { checkHelper, shareText } from '../lib/helper.ts';
import { downloadAll } from '../lib/sources.ts';
import { exportState, importState, update, useStore } from '../lib/store.ts';
import { markdown } from '../components/Chat.tsx';

export function Settings() {
  const s = useStore();
  const [note, setNote] = useState('');
  const [backup, setBackup] = useState('');
  const [saving, setSaving] = useState('');
  async function saveAll() {
    try {
      await downloadAll((done, total) => setSaving(`Downloading ${done} of ${total}…`));
      setSaving('Everything is on your phone now.');
    } catch (e) {
      setSaving((e as Error).message);
    }
  }
  return (
    <div className="page">
      <h1>Settings</h1>

      <h2>Read without internet</h2>
      <p>Books download the first time you open them. You can also get all of them now.</p>
      <button disabled={saving.startsWith('Downloading ')} onClick={saveAll}>Download all books</button>
      {saving && <p>{saving}</p>}

      <h2>Answers inside the app</h2>
      <p>This uses your Claude plan through a small helper program on your own computer. There is no extra bill. Your computer must be on. The steps are in the project’s README.</p>
      <label>
        Address of your computer
        <input value={s.helperUrl} onChange={(e) => update({ helperUrl: e.target.value })} placeholder="https://your-computer.your-network.ts.net:8799" inputMode="url" autoCapitalize="off" />
      </label>
      <label>
        Code shown by the helper
        <input type="password" value={s.helperToken} onChange={(e) => update({ helperToken: e.target.value.trim() })} autoCapitalize="off" />
      </label>
      <button disabled={!s.helperUrl || !s.helperToken} onClick={() => checkHelper().then(setNote, (e: Error) => setNote(e.message || 'Your computer could not be reached.'))}>
        Test the connection
      </button>
      {note && <p className="note">{note}</p>}

      {s.notes.length > 0 && (
        <>
          <h2>Your saved questions</h2>
          {s.notes.slice(0, 30).map((n) => (
            <details key={n.at}>
              <summary dir="auto">{n.q} <span className="dim">· {n.about}</span></summary>
              <div className="them" dir="auto" dangerouslySetInnerHTML={markdown(n.a)} />
            </details>
          ))}
        </>
      )}

      <h2>Back up your progress</h2>
      <p className="dim">Send the backup to yourself before you move to a new phone.</p>
      <div className="row">
        <button onClick={() => shareText(exportState()).then(setNote)}>Share a backup</button>
      </div>
      <textarea value={backup} onChange={(e) => setBackup(e.target.value)} rows={3} placeholder="Paste a backup here to restore it" />
      <button disabled={!backup.trim()} onClick={() => {
        try {
          importState(backup);
          setBackup('');
          setNote('Your progress is back.');
        } catch (e) {
          setNote((e as Error).message);
        }
      }}>Restore</button>

      <h2>Sources</h2>
      <p className="dim">
        Word tags: <a href="http://corpus.quran.com">Quranic Arabic Corpus</a> (GPL). Quran text: <a href="https://tanzil.net">Tanzil</a>.
        Verb tables: Qutrub by Taha Zerrouki (GPL). Font: Amiri (OFL).
        Downloaded on your phone: word meanings (Quran.com data), verse translation by Saheeh International (quran-json),
        al-Tafsir al-Muyassar (King Fahd Complex) and al-Jalalayn (spa5k/tafsir_api), hadith (fawazahmed0/hadith-api).
      </p>
    </div>
  );
}
