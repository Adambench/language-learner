// Explains the form of a Quran word from the corpus tags and its neighbours.
// The tags (case, mood, verb form) come from the Quranic Arabic Corpus. The
// "why" is worked out by simple rules, and the app says so.
import { strip } from './arabic.ts';

export type Segment = [form: string, pos: string, feats: string];
export type QWord = [gloss: string, translit: string, segments: Segment[]];

const has = (s: Segment | undefined, t: string) => !!s && s[2].split('|').includes(t);
const val = (s: Segment | undefined, key: string) => s?.[2].split('|').find((t) => t.startsWith(key + ':'))?.slice(key.length + 1) ?? '';

export const stemOf = (w: QWord): Segment =>
  w[2].find((s) => !has(s, 'PREF') && !has(s, 'SUFF')) ?? w[2][0];
export const wordText = (w: QWord) => w[2].map((s) => s[0]).join('');

const INNA = ['ان', 'إن', 'أن', 'كان', 'كأن', 'لكن', 'لعل', 'ليت'];
const KANA = ['كانَ', 'أَصْبَحَ', 'صارَ', 'لَيْسَ', 'ظَلَّ', 'أَمْسَى', 'بَاتَ', 'زالَ', 'دامَ'];
const FORM_NAMES: Record<string, string> = {
  '1': 'the basic meaning', '2': 'doing it to someone, or a lot', '3': 'doing it with or against someone',
  '4': 'causing it', '5': 'doing it to oneself', '6': 'doing it to each other', '7': 'it happens to the subject',
  '8': 'doing it for oneself', '9': 'taking on a colour', '10': 'seeking it or considering it',
};

const isInna = (s: Segment) => {
  const lem = val(s, 'LEM');
  return s[1] === 'P' && INNA.includes(strip(lem)) && /\u0651/.test(lem);
};

export type Explanation = { labels: string[]; why: string[] };

export function explain(words: QWord[], i: number): Explanation {
  const word = words[i];
  const stem = stemOf(word);
  const labels: string[] = [];
  const why: string[] = [];
  const prefixes = word[2].filter((s) => has(s, 'PREF'));
  const prev = i > 0 ? words[i - 1] : undefined;
  const prevStem = prev ? stemOf(prev) : undefined;

  for (const p of prefixes) {
    const lem = val(p, 'LEM');
    if (has(p, 'DET')) labels.push('الـ "the"');
    else if (has(p, 'CONJ')) labels.push(`${p[0]} "and / so"`);
    else if (p[1] === 'P') labels.push(`attached ${lem || p[0]}`);
  }
  for (const s of word[2].filter((x) => has(x, 'SUFF'))) {
    if (has(s, 'PRON')) labels.push(`attached pronoun ${s[0]}`);
  }

  if (stem[1] === 'V') {
    const tense = has(stem, 'PERF') ? 'past verb (ماضٍ)' : has(stem, 'IMPV') ? 'command (أمر)' : 'present verb (مضارع)';
    labels.unshift(tense);
    const vf = val(stem, 'VF');
    if (vf) why.push(`Verb form ${vf}: ${FORM_NAMES[vf] ?? ''}.`);
    if (has(stem, 'PASS')) why.push('Passive: the doer is not named, so the vowels inside the verb change.');
    const mood = val(stem, 'MOOD');
    if (has(stem, 'IMPF')) {
      const before = [...words.slice(Math.max(0, i - 2), i).flatMap((w) => w[2]), ...prefixes].reverse();
      const trigger = before.find((s) => s[1] === 'P' && !has(s, 'CONJ'));
      if (mood === 'SUBJ') {
        why.push(`Manṣūb (ends in fatha, or drops the ن)${trigger ? ` because of ${val(trigger, 'LEM')} before it` : ''}.`);
      } else if (mood === 'JUS') {
        why.push(`Majzūm (ends in sukūn, or drops a letter)${trigger ? ` because of ${val(trigger, 'LEM')}` : ', because it answers a condition or a command'}.`);
      } else {
        why.push('Marfūʿ: the normal ending, since nothing before it changes it.');
      }
    }
    return { labels, why };
  }

  if (stem[1] === 'P') {
    labels.unshift('particle (حرف): its ending never changes');
    if (isInna(stem)) why.push('One of إِنَّ and its sisters: the noun after it takes a fatha, and the news keeps a damma.');
    return { labels, why };
  }

  const kase = has(stem, 'NOM') ? 'NOM' : has(stem, 'ACC') ? 'ACC' : has(stem, 'GEN') ? 'GEN' : '';
  const names = { NOM: 'rafʿ (مرفوع)', ACC: 'naṣb (منصوب)', GEN: 'jarr (مجرور)', '': 'fixed ending (مبني)' };
  labels.unshift(has(stem, 'PRON') ? 'pronoun' : has(stem, 'ADJ') ? 'adjective' : has(stem, 'PN') ? 'name' : 'noun');
  labels.push(names[kase]);
  if (val(stem, 'VF')) why.push(`Built from verb form ${val(stem, 'VF')} (${FORM_NAMES[val(stem, 'VF')] ?? ''}).`);
  if (has(stem, 'ACT_PCPL')) why.push('Pattern of the one who does the action (اسم الفاعل).');
  if (has(stem, 'PASS_PCPL')) why.push('Pattern of the one the action is done to (اسم المفعول).');
  if (!kase) return { labels, why };

  const attached = prefixes.find((p) => p[1] === 'P' && !has(p, 'CONJ') && !has(p, 'DET') && val(p, 'LEM'));
  const joined = prefixes.some((p) => has(p, 'CONJ'));
  const prevCase = prevStem && (has(prevStem, 'NOM') ? 'NOM' : has(prevStem, 'ACC') ? 'ACC' : has(prevStem, 'GEN') ? 'GEN' : '');

  if (has(stem, 'ADJ') && prevCase === kase) {
    why.push(`Adjective (نعت): it describes ${wordText(prev!)} and copies its ending.`);
  } else if (joined && prevCase === kase) {
    why.push(`Joined with "and" to ${wordText(prev!)}, so it copies that ending (معطوف).`);
  } else if (kase === 'GEN') {
    if (attached || (prevStem?.[1] === 'P' && !has(prevStem, 'CONJ'))) {
      why.push(`Jarr because the preposition ${val(attached ?? prevStem, 'LEM')} comes before it.`);
    } else if (prevStem?.[1] === 'N' && !has(prev?.[2].at(-1), 'PRON')) {
      why.push(`Second half of "X of Y" (مضاف إليه) after ${wordText(prev!)}.`);
    } else {
      why.push('Jarr: it follows the case of an earlier word, or is owned by it.');
    }
  } else {
    // Look back a few words for the word that governs this one.
    let governor: 'inna' | 'kana' | 'verb' | '' = '';
    let nounBetween = false;
    let objectAttached = false;
    for (let j = i - 1; j >= 0 && j >= i - 5; j--) {
      const s = stemOf(words[j]);
      if (isInna(s)) { governor = 'inna'; objectAttached = words[j][2].some((x) => has(x, 'PRON')); break; }
      if (s[1] === 'V') {
        governor = KANA.includes(val(s, 'LEM')) ? 'kana' : 'verb';
        objectAttached = words[j][2].some((x) => has(x, 'SUFF') && has(x, 'PRON'));
        break;
      }
      if (s[1] === 'N') nounBetween = true;
    }
    if (kase === 'ACC') {
      if (governor === 'inna' && !nounBetween && !objectAttached) why.push('Naṣb as the subject of إِنَّ or one of its sisters (اسم إنّ).');
      else if (governor === 'kana') why.push('Naṣb as the news of كان or one of its sisters (خبر كان).');
      else if (governor === 'verb') why.push('Most likely the object of the verb (مفعول به). It can also describe how, when or why the action happens.');
      else why.push('Naṣb: usually an object or extra information. Ask about it to be sure.');
    } else {
      if (governor === 'inna') why.push('Rafʿ, most likely as the news of إِنَّ (خبر إنّ).');
      else if (governor === 'verb' && !nounBetween) why.push('Most likely the doer of the verb (فاعل).');
      else if (governor === 'kana' && !nounBetween) why.push('Rafʿ as the subject of كان or one of its sisters (اسم كان).');
      else if (!prev || !nounBetween) why.push('Most likely the subject of the sentence (مبتدأ).');
      else why.push('Rafʿ: most likely the news (خبر) about an earlier noun.');
    }
  }
  return { labels, why };
}
