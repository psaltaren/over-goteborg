// What goes on in one of those who answered the phone: they stand, go to what they hear, come for whom they see, and
// rush the last few meters. Pure: no three.js, so the tests can let them wander by themselves.

import type { Pt } from '../geo';

export type Mood = 'stands' | 'roams' | 'hears' | 'hunts';
export interface Noise { at: Pt; loud: number }

export interface Senses {
  x: number; z: number; yaw: number;
  player: Pt;
  /** Nothing between them, and the player is up and about. */
  sight: boolean;
  light: number;
  sneaking: boolean;
  /** Whether it may come close now: only so many do at a time. */
  turn: boolean;
  crawling: boolean;
  /** They are all called to where the player is, wherever that may be. */
  called: boolean;
}

export const PACES = { shamble: 0.85, lurch: 1.35, rush: 4.3, crawl: 0.62 } as const;
/** Rushes from this far off, so long, and then has to gather itself. */
export const RUSH = { from: 5.5, last: 1.5, rest: 1.7 } as const;
const FORGET = 5, SEARCH = 16;

/** How far off the player is made out. */
export const seesAt = (light: number, sneaking: boolean): number => (6 + 26 * Math.min(1, light)) * (sneaking ? 0.42 : 1);

export class Undead {
  mood: Mood = 'stands';
  goal: Pt | null = null;
  /** Seconds in this mood. */
  time = 0;
  /** Seconds left of a rush; negative while it gathers itself. */
  rushing = 0;
  private unseen = 0;
  /** Its own gait: how fast, how much it limps, which leg, how far it leans. No two alike. */
  readonly own: { pace: number; limp: number; leg: 'l' | 'r'; lean: number; tilt: number; beat: number };

  constructor(private readonly random: () => number = Math.random) {
    const r = random;
    this.own = { pace: PACES.shamble + r() * (PACES.lurch - PACES.shamble), limp: 0.15 + r() * 0.55, leg: r() < 0.5 ? 'l' : 'r', lean: 0.08 + r() * 0.26, tilt: (r() - 0.5) * 0.9, beat: r() * 7 };
  }

  private turn(mood: Mood, goal: Pt | null): void { if (mood !== this.mood) this.time = 0; this.mood = mood; this.goal = goal; }

  /** Something loud enough to reach it: the louder the more certain where. */
  hear(n: Noise, x: number, z: number): boolean {
    const d = Math.hypot(n.at[0] - x, n.at[1] - z);
    if (d > n.loud || this.mood === 'hunts') return false;
    const off = d * 0.12;
    this.turn('hears', [n.at[0] + (this.random() - 0.5) * off, n.at[1] + (this.random() - 0.5) * off]);
    this.time = 0;
    return true;
  }

  sees(s: Senses): boolean {
    if (!s.sight) return false;
    const dx = s.player[0] - s.x, dz = s.player[1] - s.z, d = Math.hypot(dx, dz);
    if (d < 1.6) return true;
    if (d > seesAt(s.light, s.sneaking) * (this.mood === 'hunts' ? 1.5 : 1)) return false;
    return this.mood === 'hunts' || (dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)) / d > 0.1;
  }

  /** Where to go now and how fast; null to stand. */
  think(dt: number, s: Senses): { to: Pt; speed: number; near: number } | null {
    this.time += dt;
    const d = Math.hypot(s.player[0] - s.x, s.player[1] - s.z);
    if (this.sees(s)) { this.unseen = 0; if (this.mood !== 'hunts') this.turn('hunts', s.player); this.goal = [s.player[0], s.player[1]]; }
    else if (this.mood === 'hunts') {
      this.unseen += dt;
      if (this.unseen > FORGET && !s.called) this.turn('hears', this.goal);
    }
    if (s.called && this.mood !== 'hunts') this.goal = [s.player[0], s.player[1]];
    // Called, they come as fast as they can carry themselves.
    const pace = s.crawling ? PACES.crawl : this.own.pace * (s.called ? 1.5 : 1);
    if (this.mood !== 'hunts') {
      this.rushing = 0;
      if (s.called) return { to: s.player, speed: pace, near: 1 };
      if (this.mood === 'hears' && this.time > SEARCH) this.turn('stands', null);
      if (!this.goal) return null;
      if (Math.hypot(this.goal[0] - s.x, this.goal[1] - s.z) < 1.2) return null;
      return { to: this.goal, speed: pace, near: 0.8 };
    }
    const to = this.goal!;
    if (s.crawling) return { to, speed: pace, near: 0.75 };
    if (this.rushing < 0) this.rushing = Math.min(0, this.rushing + dt);
    else if (this.rushing > 0) { this.rushing -= dt; if (this.rushing <= 0) this.rushing = -RUSH.rest; }
    else if (s.turn && d < RUSH.from && d > 1.3 && s.sight) this.rushing = RUSH.last;
    // Those whose turn it is not keep a little off, and round to where there is room.
    if (!s.turn && d < 2.7) {
      const side = this.own.leg === 'l' ? 1 : -1, ux = (s.x - to[0]) / Math.max(0.1, d), uz = (s.z - to[1]) / Math.max(0.1, d);
      return { to: [to[0] + ux * 2.5 - uz * side * 1.2, to[1] + uz * 2.5 + ux * side * 1.2], speed: pace * 0.8, near: 0.3 };
    }
    return { to, speed: this.rushing > 0 ? PACES.rush : pace, near: 0.72 };
  }

  /** Struck: whatever it was about to do comes to nothing. */
  shaken(): void { this.rushing = -1.1; }
}
