// Every line of `?jakt` that is heard, out of the texts themselves: who says it, and the name of its file.

import en from '../src/game/i18n/en.json';
import sv from '../src/game/i18n/sv.json';

export type Role = 'vaxeln' | 'mira' | 'shout' | 'whisper' | 'cop' | 'passer';
export interface Line { lang: 'sv' | 'en'; key: string; role: Role; text: string }

const of = (lang: Line['lang'], { msg, shout, whisper, cops, pushed }: { msg: Record<string, string>; whisper: string; shout: string[]; cops: string[]; pushed: string[] }): Line[] => [
  ...Object.entries(msg).map(([key, text]): Line => ({ lang, key, role: key.startsWith('mira') ? 'mira' : 'vaxeln', text })),
  ...shout.map((text, i): Line => ({ lang, key: `shout${i}`, role: 'shout', text })),
  { lang, key: 'whisper', role: 'whisper', text: whisper },
  ...cops.map((text, i): Line => ({ lang, key: `cop${i}`, role: 'cop', text })),
  ...pushed.map((text, i): Line => ({ lang, key: `passer${i}`, role: 'passer', text })),
];
export const LINES: Line[] = [...of('sv', sv.jakt), ...of('en', en.jakt)];
