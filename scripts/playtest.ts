// What those who tried the hunt out did, from `playtest/*.jsonl` (see `src/game/city/hunt/diary.ts` and
// docs/PROVSPELNING.md): `bun scripts/playtest.ts`, or with who it is about: `bun scripts/playtest.ts 2`.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { tell, type Line, type Told } from '../src/game/city/hunt/diary.ts';
import sv from '../src/game/i18n/sv.json' with { type: 'json' };

const DIR = 'playtest', only = process.argv[2]?.toLowerCase();
const NAMES: Record<string, string> = {
  fetch: 'Hämta paketet', carry: 'Gå till Domkyrkan', hunted: 'Jagad', label: 'Vid porten', done: 'Efter valet', lost: 'Fick börja om',
  call: 'Telefonerna ringer', first: 'Första zombien', brunn: 'Brunnsparken', station: 'Till stationen', 'wave 1': 'Våg 1', 'wave 2': 'Våg 2', 'wave 3': 'Våg 3',
  strike: 'Slå sönder tavlan', quiet: 'Tystnaden', answer: 'Telefonen ringer', over: 'Slutet', free: 'Fritt läge', rest: 'Mellan ronderna',
};
const WHY: Record<string, string> = { tram: 'spårvagn', car: 'bil', crash: 'krock', bite: 'bett', fist: 'slag', shock: 'stöt', fall: 'fall' };
const WHAT: Record<string, string> = { left: 'lämnade paketet', opened: 'öppnade det', thrown: 'gick med Mira' };
const name = (s: string) => NAMES[s] ?? s;
const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const count = (all: string[]) => [...new Set(all)].map((w) => `${all.filter((v) => v === w).length} ${WHY[w] ?? w}`).join(', ');

const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.jsonl') && (!only || f === `${only}.jsonl`)).sort() : [];
if (!files.length) { console.log('Ingen har provspelat än. Se docs/PROVSPELNING.md.'); process.exit(0); }
const all: Array<{ who: string; told: Told }> = [];
for (const f of files) {
  const sittings: Line[][] = [];
  // The last line may be cut short.
  for (const row of readFileSync(`${DIR}/${f}`, 'utf8').split('\n')) try { const l = JSON.parse(row) as Line; if (l.do === 'begin' || !sittings.length) sittings.push([]); sittings.at(-1)!.push(l); } catch { /* Not a line. */ }
  sittings.forEach((lines, i) => {
    const told = tell(lines), who = f.replace('.jsonl', ''), begin = lines[0];
    all.push({ who, told });
    console.log(`\nSpelare ${who}, omgång ${i + 1}${begin.do === 'begin' ? `, ${begin.at}` : ''} (${told.touch ? 'mobil' : 'dator'}, ${told.minutes.toFixed(0)} min)`);
    if (told.choices.length) console.log(`  Valet: ${told.choices.map((c) => WHAT[c] ?? c).join(', sedan ')}`);
    console.log(told.quit ? `  Slutade spela i: ${name(told.quit)}` : `  Kom till slut: ${told.ends.map((n) => sv.jakt.ends[n].title).join(', ')}`);
    for (const s of told.stretches) {
      const what = [s.deaths.length ? `dog ${s.deaths.length} (${count(s.deaths)})` : '', s.arrests ? `gripen ${s.arrests}` : '', s.grabbed ? `infångad ${s.grabbed}` : '', ...s.still.map((p) => `stod still ${p.seconds} s vid ${p.x},${p.z}`)].filter(Boolean).join('; ');
      console.log(`  ${name(s.name).padEnd(20)} ${time(s.seconds).padStart(6)}  ${what}`);
    }
  });
}
if (all.length > 1) {
  console.log('\nAlla tillsammans');
  for (const s of [...new Set(all.flatMap((a) => a.told.stretches.map((v) => v.name)))]) {
    const got = all.flatMap((a) => a.told.stretches.filter((v) => v.name === s)), quit = all.filter((a) => a.told.quit === s).length, still = got.reduce((n, v) => n + v.still.length, 0);
    console.log(`  ${name(s).padEnd(20)} ${got.length} omgångar, snitt ${time(got.reduce((n, v) => n + v.seconds, 0) / got.length)}, döda ${got.reduce((n, v) => n + v.deaths.length, 0)}${still ? `, stod still ${still} ggr` : ''}${quit ? `, slutade här ${quit}` : ''}`);
  }
}
