// What someone trying the hunt out does (`?jakt&prov=2`), written down on this computer and nowhere else: which stretch
// they are in, what kills them, where they stand still, and where they stop playing. Only with the dev server, which
// puts it in `playtest/` (never in the repository); a build has none of this. `bun scripts/playtest.ts` reads it.
// Who plays is a number or a letter, never a name. Pure but for `post`.

/** What is looked at every frame. */
export interface Seen { stretch: string; x: number; z: number; health: number; dead: string | null; arrests: number; caught: number; tale: string | null; end: number | null; kills: number; busy: boolean }
/** `t` is seconds since the page was opened, by the clock on the wall. */
export type Line = { t: number; do: 'begin'; at: string; touch: boolean; size: string; build: string; from: number | null }
  | { t: number; do: 'stretch'; to: string; x: number; z: number }
  | { t: number; do: 'dead'; why: string; stretch: string; x: number; z: number }
  | { t: number; do: 'arrested' | 'grabbed'; stretch: string }
  | { t: number; do: 'choice'; what: string }
  | { t: number; do: 'end'; n: number }
  | { t: number; do: 'here'; x: number; z: number; health: number; kills: number; busy: boolean }
  | { t: number; do: 'away' };

/** Seconds between two looks at where they are, and between two times it is sent. */
const LOOK = 5, SEND = 5;
/** Within so many meters for so many seconds is to stand still; longer without a line is a pause. */
const STILL = { m: 4, s: 30 }, PAUSE = 15;

/** The number or letter in the address, made safe for a file's name; null without one. */
export const player = (query: string): string | null => /^[a-z0-9]{1,12}$/.exec(new URLSearchParams(query).get('prov')?.toLowerCase() ?? '')?.[0] ?? null;

export class Diary {
  private lines: Line[] = [];
  private was: Seen | null = null;
  private look = 0;
  private sent = 0;

  constructor(private readonly now: () => number, private readonly send: (lines: Line[], last: boolean) => void) {}

  begin(what: Omit<Extract<Line, { do: 'begin' }>, 't' | 'do'>): void { this.lines.push({ t: this.at(), do: 'begin', ...what }); this.flush(); }

  /** Every frame that is played; not while the game is paused. */
  watch(s: Seen): void {
    const t = this.at(), w = this.was, x = Math.round(s.x), z = Math.round(s.z);
    if (s.stretch !== w?.stretch) this.lines.push({ t, do: 'stretch', to: s.stretch, x, z });
    if (s.tale && s.tale !== w?.tale) this.lines.push({ t, do: 'choice', what: s.tale });
    if (s.dead && !w?.dead) this.lines.push({ t, do: 'dead', why: s.dead, stretch: s.stretch, x, z });
    if (w && s.arrests > w.arrests) this.lines.push({ t, do: 'arrested', stretch: s.stretch });
    if (w && s.caught > w.caught) this.lines.push({ t, do: 'grabbed', stretch: s.stretch });
    if (s.end !== null && s.end !== w?.end) this.lines.push({ t, do: 'end', n: s.end });
    if (!w || t - this.look >= LOOK) { this.look = t; this.lines.push({ t, do: 'here', x, z, health: Math.round(s.health), kills: s.kills, busy: s.busy }); }
    this.was = { ...s };
    if (t - this.sent >= SEND) this.flush();
  }

  /** The page is closed, or another one looked at. */
  away(): void { this.lines.push({ t: this.at(), do: 'away' }); this.flush(true); }

  private flush(last = false): void { this.sent = this.at(); if (this.lines.length) this.send(this.lines.splice(0), last); }
  private at(): number { return Math.round(this.now() * 10) / 10; }
}

export interface Told {
  touch: boolean; minutes: number; ends: number[]; choices: string[];
  /** Where they were when they stopped, if it was before an end. */
  quit: string | null;
  stretches: Array<{ name: string; seconds: number; deaths: string[]; arrests: number; grabbed: number; still: Array<{ x: number; z: number; seconds: number }> }>;
}

/** One sitting, from `begin` to the last line. Time in the pause is not counted. */
export function tell(lines: Line[]): Told {
  const out: Told = { touch: false, minutes: 0, ends: [], choices: [], quit: null, stretches: [] };
  const of = (name: string) => out.stretches.find((s) => s.name === name) ?? (out.stretches.push({ name, seconds: 0, deaths: [], arrests: 0, grabbed: 0, still: [] }), out.stretches.at(-1)!);
  let now: string | null = null, before = lines[0]?.t ?? 0, over = false, spot: { x: number; z: number; t: number } | null = null;
  const settle = (t: number) => { if (spot && now && t - spot.t >= STILL.s) of(now).still.push({ x: spot.x, z: spot.z, seconds: Math.round(t - spot.t) }); spot = null; };
  for (const l of lines) {
    const gap = l.t - before;
    if (gap > PAUSE) settle(before);
    else if (now) of(now).seconds += gap;
    before = l.t;
    if (l.do === 'begin') out.touch = l.touch;
    else if (l.do === 'stretch') { settle(l.t); now = l.to; of(now); over = false; }
    else if (l.do === 'dead') { settle(l.t); of(l.stretch).deaths.push(l.why); }
    else if (l.do === 'arrested') of(l.stretch).arrests++;
    else if (l.do === 'grabbed') of(l.stretch).grabbed++;
    else if (l.do === 'choice') out.choices.push(l.what);
    else if (l.do === 'end') { out.ends.push(l.n); over = true; }
    else if (l.do === 'here') {
      if (l.busy) settle(l.t);
      else if (!spot || Math.hypot(l.x - spot.x, l.z - spot.z) > STILL.m) { settle(l.t); spot = { x: l.x, z: l.z, t: l.t }; }
    }
  }
  settle(before);
  out.minutes = out.stretches.reduce((n, s) => n + s.seconds, 0) / 60;
  out.quit = over ? null : now;
  return out;
}

/** To the dev server; what is left when the page closes goes all the same. */
export const post = (who: string) => (lines: Line[], last: boolean): void => {
  const body = new Blob([lines.map((l) => JSON.stringify(l)).join('\n') + '\n'], { type: 'application/json' }), to = `/prov?who=${who}`;
  if (last) navigator.sendBeacon(to, body); else void fetch(to, { method: 'POST', body }).catch(() => {});
};
