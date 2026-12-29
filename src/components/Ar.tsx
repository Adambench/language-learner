import { createContext, useContext } from 'react';
import { strip, tokens } from '../lib/arabic.ts';

export type Picked = { word: string; sentence: string; quran?: { surah: number; verse: number; index: number } };
export const PickContext = createContext<(p: Picked) => void>(() => {});

/** A line of Arabic where every word can be tapped. */
export function ArLine({ text, vowels = true, className = '' }: { text: string; vowels?: boolean; className?: string }) {
  const pick = useContext(PickContext);
  return (
    <p className={`ar ${className}`} dir="rtl" lang="ar">
      {tokens(text).map((t, i) =>
        t.word ? (
          <span key={i} className="w" onClick={() => pick({ word: t.text, sentence: text })}>
            {vowels ? t.text : strip(t.text)}
          </span>
        ) : (
          <span key={i}>{t.text}</span>
        ),
      )}
    </p>
  );
}
