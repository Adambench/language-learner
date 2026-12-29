// Questions to Claude, at no extra cost, in one of two ways:
//  1. the helper on the learner's own computer, which uses their Claude login
//  2. sharing the question into the Claude app
import { Share } from '@capacitor/share';
import { getState } from './store.ts';

export type Turn = { role: 'user' | 'assistant'; content: string };

export const TEACHER = `You are a patient Arabic teacher for an adult learner who reads the Arabic letters and knows basic words. The learner wants to understand classical books and tafsir without vowel marks, and later to speak.
Answer in simple English with short sentences. Give Arabic with full vowel marks.
When asked why a sentence is built a certain way: name the job of each word (mubtada, khabar, fail, mafool, mudaf ilayh and so on), say what decides its ending, give the root and pattern when it helps, and point to the one rule behind it.
If you are not sure, or scholars of grammar differ, say so. Do not give religious rulings; say what the text says and suggest asking a scholar for rulings.`;

export const hasHelper = () => !!(getState().helperUrl && getState().helperToken);

const base = () => getState().helperUrl.trim().replace(/\/+$/, '');

export async function checkHelper(): Promise<string> {
  const r = await fetch(`${base()}/health`, { headers: { authorization: `Bearer ${getState().helperToken}` } });
  if (r.status === 401) throw new Error('The computer answered, but the code is wrong.');
  if (!r.ok) throw new Error(`The computer answered with an error (${r.status}).`);
  return 'Connected to your computer.';
}

/** Streams the answer. `onText` gets the whole answer so far. */
export async function ask(system: string, turns: Turn[], onText: (all: string) => void, signal?: AbortSignal): Promise<string> {
  let response: Response;
  try {
    response = await fetch(`${base()}/ask`, {
      method: 'POST',
      headers: { authorization: `Bearer ${getState().helperToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ system, turns }),
      signal,
    });
  } catch {
    throw new Error('Your computer could not be reached. Check that it is on and that Tailscale is connected.');
  }
  if (!response.ok || !response.body) {
    throw new Error(response.status === 401 ? 'The code in Settings is wrong.' : `Your computer said: ${await response.text()}`);
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let all = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    all += value;
    onText(all);
  }
  if (!all.trim()) throw new Error('No answer came back. Try again.');
  return all;
}

export async function shareToClaude(prompt: string): Promise<string> {
  try {
    await Share.share({ text: prompt, dialogTitle: 'Send to the Claude app' });
    return 'Pick Claude in the list.';
  } catch {
    await navigator.clipboard.writeText(prompt);
    return 'Copied. Paste it into the Claude app.';
  }
}

/** Hands text to whichever app the learner picks. */
export async function shareText(text: string): Promise<string> {
  try {
    await Share.share({ text });
    return '';
  } catch {
    await navigator.clipboard.writeText(text);
    return 'Copied.';
  }
}
