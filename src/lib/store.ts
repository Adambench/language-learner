// Everything the learner has done, kept on the phone.
import { Preferences } from '@capacitor/preferences';
import { useSyncExternalStore } from 'react';
import { createEmptyCard, fsrs, Rating, type Card, type Grade } from 'ts-fsrs';
import { strip } from './arabic.ts';
import type { Entry } from './lexicon.ts';

export type MyText = { id: string; title: string; body: string; added: number };
export type Note = { q: string; a: string; about: string; at: number };
export type State = {
  lang: string;
  lessons: Record<string, 'done' | 'skipped'>;
  known: Record<string, 1>;
  cards: Record<string, Card>;
  texts: MyText[];
  notes: Note[];
  place: Record<string, number>;
  vowels: boolean;
  translation: boolean;
  size: number;
  helperUrl: string;
  helperToken: string;
  dialect: string;
};

const fresh: State = {
  lang: 'ar', lessons: {}, known: {}, cards: {}, texts: [], notes: [], place: {},
  vowels: true, translation: false, size: 26, helperUrl: '', helperToken: '', dialect: 'Fusha',
};
const KEY = 'language-learner:v1';
let state: State = fresh;
const listeners = new Set<() => void>();

export async function loadState() {
  const { value } = await Preferences.get({ key: KEY });
  if (value) state = revive({ ...fresh, ...JSON.parse(value) });
}

function revive(s: State): State {
  for (const c of Object.values(s.cards)) {
    c.due = new Date(c.due);
    if (c.last_review) c.last_review = new Date(c.last_review);
  }
  return s;
}

export function update(change: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof change === 'function' ? change(state) : change) };
  void Preferences.set({ key: KEY, value: JSON.stringify(state) });
  listeners.forEach((l) => l());
}

export const getState = () => state;
export const useStore = () =>
  useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), getState);

/** The key a word is remembered by. */
export const wordKey = (e: { lemma: string; kind: string }) => `${e.lemma}|${e.kind === 'verb' ? 'v' : 'n'}`;
export const isKnown = (s: State, e: Entry) => !!s.known[wordKey(e)];

export function markKnown(e: Entry, known = true) {
  update((s) => {
    const k = { ...s.known };
    const cards = { ...s.cards };
    const key = wordKey(e);
    if (known) {
      k[key] = 1;
      delete cards[key];
    } else delete k[key];
    return { known: k, cards };
  });
}

export function learn(e: Entry) {
  update((s) => {
    const key = wordKey(e);
    const known = { ...s.known };
    delete known[key];
    return { known, cards: s.cards[key] ? s.cards : { ...s.cards, [key]: createEmptyCard() } };
  });
}

const scheduler = fsrs();
export function grade(key: string, rating: Grade) {
  update((s) => ({ cards: { ...s.cards, [key]: scheduler.next(s.cards[key], new Date(), rating).card } }));
}
export const dueCards = (s: State) =>
  Object.entries(s.cards)
    .filter(([, c]) => c.due.getTime() <= Date.now())
    .sort((a, b) => a[1].due.getTime() - b[1].due.getTime())
    .map(([k]) => k);
export { Rating };

/** A backup the learner can copy somewhere safe. The helper secret stays out. */
export const exportState = () => JSON.stringify({ ...state, helperToken: '' });
export function importState(json: string) {
  const data = JSON.parse(json) as State;
  if (typeof data !== 'object' || !data || !data.lessons || !data.known) throw new Error('This is not a backup from this app.');
  update(revive({ ...fresh, ...data, helperToken: state.helperToken }));
}

export const sameWord = (a: string, b: string) => strip(a) === strip(b);
