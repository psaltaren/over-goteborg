// What follows on the label: every phone in the city rings, the couriers who were before come back, and there is a
// way through them to what calls. One goal at a time: the first of them, the pistol, the station, the thing itself.
// Pure, as `story.ts`: told where everyone is, it answers with what happens.

import { PLACES, type Pt } from '../geo';
import { atFirst, atLast, DRAWN, type Beside, type Tale } from './deeds';
import type sv from '../../i18n/sv.json';
import type { Message } from './story';

/** What is only read, never heard: what is written depends on what was done with the parcel. */
export type Note = keyof typeof sv.jakt.notes;

export type Act = 'call' | 'first' | 'brunn' | 'station' | 'wave' | 'strike' | 'quiet' | 'answer' | 'over' | 'free' | 'rest';

export type NightBeat =
  | { do: 'message'; id: Message | Note }
  /** Every phone rings and people run; Mira gives away the crowbar; a place to come back to; the pistol; shots found. */
  | { do: 'ring' } | { do: 'crowbar' } | { do: 'checkpoint' } | { do: 'gun' } | { do: 'shots'; n: number }
  /** The next lot of them; the thing lies open to be struck; it is done with; one's own phone rings; a record. */
  | { do: 'wave'; n: number } | { do: 'open' } | { do: 'silence' } | { do: 'phone' } | { do: 'round'; n: number }
  /** The parcel's own telephone is one's to throw; Mira comes, or is called and stands still. */
  | { do: 'line' } | { do: 'mira'; now: Beside };

export interface NightScene {
  player: Pt;
  /** In the station's hall. */
  inside: boolean;
  /** So many of them are done with since it began, and how many times the thing has been broken open. */
  killed: number; smashed: number;
  up: boolean;
}

/** Where the police car stands, and the street's side of Grand Central's east door. */
export const CAR_AT: Pt = PLACES.Brunnsparken;
export const STATION: Pt = [16.4, -4];
export const WAVES = 3;

const off = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** How many come in each of the hall's waves, and when one plays on for its own sake. */
const HALL = [5, 7, 9];
/** What share of them comes for whoever has fallen so many times since the last safe place. */
const EASED = [1, 1, 0.6, 0.48, 0.38, 0.3];
export const roundOf = (n: number): number => Math.min(26, 3 + n * 2);

export class Night {
  act: Act = 'call';
  /** The wave one is in, from 1. */
  wave = 0;
  /** Killed since the last safe place: from the second time on there are fewer of them for each. */
  deaths = 0;
  private time = 0;
  /** So many to be rid of, counted from so many killed. */
  private lot: { n: number; from: number; whole: number } | null = null;
  private killed = 0;
  private readonly said = new Set<Message | Note>();
  private readonly wait: Array<Message | Note> = [];
  mira: Beside;
  private hush = 0;
  private armed = false;

  /** `small` for a phone: fewer of them at a time. */
  constructor(readonly small = false, act: Act = 'call', readonly tale: Tale = { deed: 'left', heard: false }) { this.act = act; this.mira = atFirst(tale); }

  private size(n: number): number { return Math.max(1, Math.round(n * (this.small ? 0.6 : 1) * EASED[Math.min(this.deaths, EASED.length - 1)])); }
  private send(whole: number): void { this.lot = { n: this.size(whole), from: this.killed, whole }; }
  /** A wave in the hall: fewer for whoever meets them alone. */
  private hall(n: number): number { return HALL[n - 1] * (this.mira === 'gone' ? 0.75 : 1); }
  private go(act: Act): void { this.act = act; this.time = 0; this.lot = null; }
  private tell(id: Message | Note, now = false): void { if (this.said.has(id)) return; this.said.add(id); if (now) { this.wait.unshift(id); this.hush = 0; } else this.wait.push(id); }

  /** How many are left of the lot one is to be rid of; null when there is none. */
  get left(): number | null { return this.lot ? Math.max(0, this.lot.n - (this.killed - this.lot.from)) : null; }

  /** How many there should be about now. */
  get want(): number {
    if (this.act === 'brunn') return this.time < 4 ? 0 : this.size(7 * this.drawn);
    if (this.act === 'station') return this.time < 4 ? 0 : this.size(11 * this.drawn);
    return this.left ?? 0;
  }

  /** More of them in the streets, for whoever carries a line of their own. */
  private get drawn(): number { return this.tale.deed === 'opened' ? DRAWN : 1; }

  /** They come at one by themselves, wherever one is. */
  get called(): boolean { return this.lot !== null; }

  get target(): Pt | null { return this.act === 'brunn' ? CAR_AT : this.act === 'station' ? STATION : null; }

  /** Up again at the last safe place: the lot one was at begins anew. */
  died(): void { this.deaths++; if (this.act === 'wave') this.send(this.hall(this.wave)); else if (this.lot) this.send(this.lot.whole); }

  private checkpoint(out: NightBeat[]): void { this.deaths = 0; out.push({ do: 'checkpoint' }); }

  private next(out: NightBeat[]): void {
    this.wave++;
    this.go('wave');
    this.send(this.hall(this.wave));
    this.tell((['wave1', 'wave2', 'wave3'] as const)[this.wave - 1], true);
    out.push({ do: 'wave', n: this.wave }, { do: 'shots', n: this.wave === 1 ? 8 : 4 });
    if (this.wave !== WAVES) return;
    const now = atLast(this.tale, this.mira);
    if (now === this.mira) return;
    this.mira = now;
    this.tell(now === 'called' ? 'calledMira' : 'miraBack', true);
    out.push({ do: 'mira', now });
  }

  /** The telephone taken out of Mira's hand. */
  freed(): boolean { if (this.mira !== 'called') return false; this.mira = 'here'; return true; }

  /** For its own sake, round after round. */
  free(): void { this.wave = 0; this.go('rest'); }

  update(dt: number, s: NightScene): NightBeat[] {
    const out: NightBeat[] = [];
    if (this.time === 0 && this.act === 'call') { out.push({ do: 'ring' }); this.tell('call', true); }
    this.time += dt;
    this.hush -= dt;
    this.killed = s.killed;
    switch (this.act) {
      case 'call':
        if (this.time > 7) { this.go('first'); this.tell('miraBar', true); this.lot = { n: 1, from: s.killed, whole: 1 }; out.push({ do: 'crowbar' }); if (this.tale.deed === 'opened') out.push({ do: 'line' }); this.checkpoint(out); }
        break;
      case 'first':
        if (this.left === 0) {
          if (!this.armed) { this.armed = true; this.send(3); this.tell('miraLimbs', true); }
          else { this.go('brunn'); this.tell('miraCar', true); this.tell('taunt'); this.checkpoint(out); }
        }
        break;
      case 'brunn':
        if (s.up && off(s.player, CAR_AT) < 14) this.tell('near2');
        break;
      case 'station':
        if (this.time > 18) this.tell(this.tale.deed);
        if (this.time > 40) this.tell('taunt2');
        if (s.inside) { this.checkpoint(out); this.tell('hall', true); this.next(out); }
        break;
      case 'wave':
        if (this.left === 0) { this.go('strike'); this.tell('miraStrike', true); out.push({ do: 'open' }); }
        break;
      case 'strike':
        if (s.smashed >= this.wave) {
          if (this.wave < WAVES) { this.checkpoint(out); this.next(out); }
          else { this.go('quiet'); this.wait.length = 0; this.freed(); out.push({ do: 'silence' }); }
        }
        break;
      case 'quiet':
        if (this.time > 9) { this.go('answer'); out.push({ do: 'phone' }); }
        break;
      case 'rest':
        if (this.time > (this.wave ? 9 : 4)) { this.wave++; this.go('free'); this.send(roundOf(this.wave)); if (this.wave > 1) out.push({ do: 'shots', n: 5 }); }
        break;
      case 'free':
        if (this.left === 0) { out.push({ do: 'round', n: this.wave }); this.checkpoint(out); this.go('rest'); }
        break;
    }
    if (this.hush <= 0 && this.wait.length) { out.push({ do: 'message', id: this.wait.shift()! }); this.hush = 8.5; }
    return out;
  }

  /** Taken by the police: the pistol lies in their car again. True if it is needed. */
  taken(): boolean {
    if (this.act !== 'station') return false;
    this.go('brunn');
    return true;
  }

  /** The pistol is taken out of the car. */
  armedWith(): NightBeat[] {
    if (this.act !== 'brunn') return [];
    const out: NightBeat[] = [{ do: 'gun' }];
    this.go('station');
    this.tell('miraGun', true);
    this.tell('miraStation');
    this.checkpoint(out);
    return out;
  }
}
