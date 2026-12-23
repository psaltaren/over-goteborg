// The voices of `?jakt`, recorded once with Google's Gemini and kept as files: `bun scripts/hunt-voices.ts` says what
// is missing and about what it costs, `--yes` records it (needs GEMINI_API_KEY), `--again key,key` does some over, and
// `--check` writes down what is heard in each (whisper-cli and WHISPER_MODEL) and compares it with the text.
// Nothing is asked of Google while the game is played.

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { LINES, type Role } from './hunt-lines';

// A hundred lines a day for each of the two; the lighter one has the same voices (TTS_MODEL=gemini-3.8-flash-lite-tts).
const MODEL = process.env.TTS_MODEL ?? 'gemini-3.8-flash-tts';
/** Dollars per token of sound: the dearest of Google's listed prices, so that the sum is never too low. */
const PRICE = 20 / 1e6;
/** Stops here, in dollars. Ten kronor were agreed on in all, and some went to a first try. */
const MOST = 0.3;
/** Seconds between two requests: ten a minute are allowed. */
const EVERY = 6.3;
const VOICE: Record<Role, { name: string; how: string }> = {
  vaxeln: { name: 'Charon', how: 'a calm, polite telephone dispatcher, a little too friendly, slow and close to the microphone, quietly unsettling' },
  mira: { name: 'Leda', how: 'low, urgent and out of breath, speaking into a phone, determined' },
  shout: { name: 'Leda', how: 'shouted desperately across a street, pleading' },
  whisper: { name: 'Leda', how: 'whispered close by, hoarse and frightened, almost without voice' },
  cop: { name: 'Orus', how: 'shouted as a firm order by a police officer' },
  passer: { name: 'Kore', how: 'annoyed and startled' },
};
const OUT = 'public/audio/jakt', arg = process.argv, again = new Set(arg.includes('--again') ? arg[arg.indexOf('--again') + 1].split(',') : []);
const file = (lang: string, key: string) => join(OUT, lang, `${key}.mp3`);
const ff = (...a: string[]) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]); if (r.status) throw new Error(String(r.stderr)); };
const tmp = join(tmpdir(), 'hunt-voices');
mkdirSync(tmp, { recursive: true });

if (arg.includes('--check')) {
  const plain = (s: string) => s.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
  let bad = 0;
  // A Swedish model turns English into Swedish, so those are listened to elsewhere (a fraction of an öre each).
  const listen = async (path: string): Promise<string> => {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.7-flash:generateContent', {
      method: 'POST', headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY!, 'content-type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: 'Write down exactly what is said, word for word, in the language spoken. Only the words.' }, { inlineData: { mimeType: 'audio/mp3', data: readFileSync(path).toString('base64') } }] }] }),
    });
    const j = await r.json() as { error?: { message: string }; candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    return j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ?? `(${j.error?.message.slice(0, 120)})`;
  };
  const one = async (l: (typeof LINES)[number]) => {
    if (arg.includes('--lang') && l.lang !== arg[arg.indexOf('--lang') + 1]) return;
    if (again.size && !again.has(l.key) && !again.has(`${l.lang}/${l.key}`)) return;
    const wav = join(tmp, `${l.lang}-${l.key}.wav`);
    // Whisper wants some length to go by.
    ff('-i', file(l.lang, l.key), '-af', 'apad=pad_dur=1.5', '-ar', '16000', '-ac', '1', wav);
    const heard = l.lang === 'en' ? await listen(file(l.lang, l.key)) : String(spawnSync('whisper-cli', ['-m', process.env.WHISPER_MODEL!, '-l', l.lang, '-nt', '-np', '-f', wav]).stdout).trim(), a = plain(l.text), b = new Set(plain(heard));
    const share = a.filter((w) => b.has(w)).length / a.length, ok = share >= 0.7;
    if (!ok) bad++;
    console.log(`${ok ? 'ok ' : 'BAD'} ${l.lang} ${l.key} ${share.toFixed(2)}${share < 1 ? `: "${l.text}" was heard as "${heard}"` : ''}`);
  };
  // A few at a time.
  const left = [...LINES];
  await Promise.all(Array.from({ length: 5 }, async () => { for (let l = left.shift(); l; l = left.shift()) await one(l); }));
  process.exit(bad ? 1 : 0);
}

const todo = LINES.filter((l) => again.has('all') || again.has(l.key) || again.has(`${l.lang}/${l.key}`) || !existsSync(file(l.lang, l.key)));
const guess = todo.reduce((n, l) => n + l.text.length / 13 + 0.5, 0);
console.log(`${todo.length} of ${LINES.length} lines to record, about ${Math.round(guess)} s: $${(guess * 25 * PRICE).toFixed(2)}`);
if (!arg.includes('--yes')) process.exit(0);
let spent = 0, next = 0;
const queue = [...todo], failed: string[] = [];
const wait = (seconds: number) => new Promise((d) => setTimeout(d, seconds * 1000));
interface Answer { error?: { message: string }; steps?: Array<{ type: string; content?: Array<{ type: string; data?: string }> }> }
const record = async (l: (typeof LINES)[number]) => {
  const v = VOICE[l.role];
  for (let turn = 0; turn < 4; turn++) {
    if (spent > MOST) throw new Error(`Stopped at $${spent.toFixed(2)}`);
    const now = Date.now() / 1000, at = Math.max(now, next);
    next = at + EVERY;
    await wait(at - now);
    // The text is read word for word, so how it is said goes in a field of its own.
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST', headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY!, 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, input: [{ type: 'user_input', content: [{ type: 'text', text: l.text.replace(/\p{Lu}{3,}/gu, (w) => w.toLowerCase()).replace(/^./u, (c) => c.toUpperCase()), annotations: [{ type: 'speech_metadata', style: `${v.how}, native ${l.lang === 'sv' ? 'Swedish speaker with a standard Swedish accent' : 'speaker of British English'}` }] }] }], response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice: v.name }] } }),
    });
    const j = await r.json() as Answer, data = j.steps?.filter((s) => s.type === 'model_output').flatMap((s) => s.content ?? []).filter((c) => c.type === 'audio').at(-1)?.data;
    if (!data) { console.log(`   ${l.lang} ${l.key}: ${r.status} ${j.error?.message.slice(0, 160) ?? 'no sound'}`); if (r.status === 429) next += 30; continue; }
    const raw = join(tmp, `${l.lang}-${l.key}.raw.wav`), sound = Buffer.from(data, 'base64'), long = sound.length / 48000;
    spent += long * 25 * PRICE;
    // Far longer than the line is: something else was said too.
    if (long > 4 + l.text.length / 7) { console.log(`   ${l.lang} ${l.key}: ${long.toFixed(1)} s, again`); continue; }
    writeFileSync(raw, sound);
    // The silence before and after goes, and all are as loud as each other.
    const cut = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03', trim = `${cut},areverse,${cut},areverse,loudnorm=I=-17:TP=-1.5:LRA=9,apad=pad_dur=0.12`;
    ff('-i', raw, '-af', trim, '-ar', '24000', '-ac', '1', '-b:a', '40k', '-map_metadata', '-1', file(l.lang, l.key));
    return;
  }
  failed.push(`${l.lang}/${l.key}`);
};
for (const lang of ['sv', 'en']) mkdirSync(join(OUT, lang), { recursive: true });
await Promise.all([0, 1, 2, 3].map(async () => { for (let l = queue.shift(); l; l = queue.shift()) await record(l); }));
// Lines that are no longer said go.
for (const lang of ['sv', 'en']) for (const f of readdirSync(join(OUT, lang))) if (!LINES.some((l) => l.lang === lang && `${l.key}.mp3` === f)) rmSync(join(OUT, lang, f));
console.log(`$${spent.toFixed(3)} at most${failed.length ? `, not recorded: ${failed.join(' ')}` : ''}`);
process.exit(failed.length ? 1 : 0);
