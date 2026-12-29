import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { loadState } from './lib/store.ts';
import '@fontsource/amiri/arabic-400.css';
import '@fontsource/amiri/arabic-700.css';
import './styles.css';

void loadState()
  .catch(() => {})
  .then(() => createRoot(document.getElementById('root')!).render(<App />));
