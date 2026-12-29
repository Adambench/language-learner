import { App as Native } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useEffect, useState } from 'react';
import { loadCore, useLoad } from './lib/content.ts';
import { update, useStore } from './lib/store.ts';
import { takeSharedText } from './lib/shared-text.ts';
import { PickContext, type Picked } from './components/Ar.tsx';
import { WordSheet } from './components/WordSheet.tsx';
import { Learn } from './pages/Learn.tsx';
import { Read } from './pages/Read.tsx';
import { Settings } from './pages/Settings.tsx';
import { Talk } from './pages/Talk.tsx';
import { Words } from './pages/Words.tsx';

const TABS = [['learn', 'Learn', '📚'], ['read', 'Read', '📖'], ['words', 'Words', '🔤'], ['talk', 'Practise', '💬'], ['settings', 'Settings', '⚙️']];

function useRoute() {
  const read = () => location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent).filter(Boolean);
  const [path, set] = useState(read);
  useEffect(() => {
    const on = () => set(read());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return path;
}

/** Text sent from another app becomes a saved text, opened straight away. */
async function openSharedText() {
  const body = await takeSharedText();
  if (!body) return;
  const id = String(Date.now());
  update((s) => ({ texts: [{ id, title: body.slice(0, 30), body, added: Date.now() }, ...s.texts] }));
  location.hash = `#/read/mine/${id}`;
}

export function App() {
  const s = useStore();
  const path = useRoute();
  const [picked, setPicked] = useState<Picked | null>(null);
  const { data: core, error } = useLoad(() => loadCore(s.lang), [s.lang]);
  const tab = TABS.some(([id]) => id === path[0]) ? path[0] : 'learn';

  useEffect(() => setPicked(null), [path.join('/')]);
  useEffect(() => {
    void openSharedText();
    if (!Capacitor.isNativePlatform()) return;
    const resumed = Native.addListener('resume', () => void openSharedText());
    const opened = Native.addListener('appStateChange', (a) => a.isActive && void openSharedText());
    return () => {
      void resumed.then((l) => l.remove());
      void opened.then((l) => l.remove());
    };
  }, []);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const back = Native.addListener('backButton', ({ canGoBack }) => {
      if (document.querySelector('.backdrop')) document.querySelector<HTMLButtonElement>('.sheet .close')?.click();
      else if (canGoBack) history.back();
      else void Native.exitApp();
    });
    return () => void back.then((l) => l.remove());
  }, []);

  return (
    <PickContext.Provider value={setPicked}>
      <main style={{ ['--ar-size' as string]: `${s.size}px` }}>
        {error && <div className="page"><p className="bad">{error}</p></div>}
        {!core && !error && <div className="page"><p>Opening your books… The first time takes a little longer.</p></div>}
        {core && !core.hasMeanings && tab !== 'settings' && (
          <p className="page note">Word meanings have not downloaded yet. Connect to the internet and open the app again.</p>
        )}
        {core && tab === 'learn' && <Learn core={core} id={path[1]} />}
        {core && tab === 'read' && <Read core={core} path={path.slice(1)} />}
        {core && tab === 'words' && <Words core={core} path={path.slice(1)} />}
        {tab === 'talk' && <Talk core={core} mode={path[1]} />}
        {tab === 'settings' && <Settings />}
      </main>
      <nav>
        {TABS.map(([id, label, icon]) => (
          <a key={id} href={`#/${id}`} className={tab === id ? 'on' : ''}>
            <span>{icon}</span>
            {label}
          </a>
        ))}
      </nav>
      {picked && core && <WordSheet picked={picked} core={core} onClose={() => setPicked(null)} />}
    </PickContext.Provider>
  );
}
