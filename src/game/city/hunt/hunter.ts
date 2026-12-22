// The one in the yellow raincoat: what they know of the player, and what they do about it. Seen, heard and followed by
// the blood; lost in the dark and behind walls. Pure: no three.js, so the tests can play it out by themselves.

import type { Pt } from '../geo';

export type Mood = 'stalk' | 'chase' | 'search' | 'reel';

/** What the hunter can tell this moment. */
export interface Senses {
  x: number; z: number; yaw: number;
  player: Pt;
  /** Nothing stands between their eyes. */
  sight: boolean;
  /** How lit the player is, 0 to 1. */
  light: number;
  sneaking: boolean;
  /** How far off the player is heard now, in meters. */
  noise: number;
  /** The freshest blood lying near the hunter, if any. */
  trail: Pt | null;
}

/** Following at this distance; chasing at this speed against the player's 7 at a run and 3.4 at a walk. */
export const PACES = { stalk: 1.9, catchUp: 4.4, chase: 6.3, search: 3.1 } as const;
const KEEP = { near: 24, far: 38 };
/** Out of sight this long and the hunter only has the last place seen; searching this long and they go back to following. */
const FORGET = 2.6, SEARCH = 26;
/** So long they only follow, once hunting, before they try again. */
const PATIENCE = 28;

/** How far off someone is seen: from a few meters, sneaking in the dark, to across a square under the lamps. */
export const sightRange = (light: number, sneaking: boolean): number => (9 + 46 * Math.min(1, light)) * (sneaking ? 0.5 : 1);
/** How far the player is heard: running on wet stone, walking, sneaking, on the scooter, standing. */
export const noiseOf = (speed: number, sneaking: boolean, riding: boolean): number => (riding ? 24 : speed < 0.3 ? 1.5 : sneaking ? 2.5 : speed > 5 ? 22 : 9);

export class Hunter {
  mood: Mood = 'stalk';
  /** How sure they are of seeing the player, 0 to 1; at 1 the chase is on. */
  sure = 0;
  /** Where they last knew the player to be. */
  last: Pt = [0, 0];
  /** Seconds in this mood. */
  time = 0;
  private unseen = 0;
  private probe: Pt | null = null;
  private probed = 0;
  /** Not until the story lets them does following turn into a chase. */
  let = false;

  constructor(private readonly random: () => number = Math.random, private readonly somewhere: (from: Pt, near: number, far: number) => Pt | null = () => null) {}

  private turn(mood: Mood): void { this.mood = mood; this.time = 0; this.unseen = 0; this.probe = null; this.probed = 0; }

  /** Struck, run over or shaken off: out of it for a while (`seconds`), and then looking again. */
  reel(seconds: number): void { this.turn('reel'); this.time = -seconds; this.sure = 0; }

  chase(at: Pt): void { this.last = at; this.sure = 1; this.turn('chase'); }

  /** Sees the player now: in front (or right beside), near enough for the light, and nothing between. */
  sees(s: Senses): boolean {
    if (!s.sight) return false;
    const dx = s.player[0] - s.x, dz = s.player[1] - s.z, d = Math.hypot(dx, dz);
    if (d < 3) return true;
    const ahead = (dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)) / d;
    const range = sightRange(s.light, s.sneaking) * (this.mood === 'chase' ? 1.35 : 1);
    return d < range && ahead > (this.mood === 'chase' ? -0.2 : 0.25);
  }

  /** What to do now: where to go and how fast; null to stand and look at the player's way. */
  think(dt: number, s: Senses): { to: Pt; speed: number } | null {
    this.time += dt;
    const d = Math.hypot(s.player[0] - s.x, s.player[1] - s.z);
    if (this.mood === 'reel') {
      if (this.time >= 0) this.turn('search');
      return null;
    }
    const sees = this.sees(s), hears = d < s.noise;
    if (this.mood === 'chase') {
      this.unseen = sees ? 0 : this.unseen + dt;
      // For a moment yet they guess right about which way one went.
      if (sees || hears || this.unseen < 0.8) this.last = s.player;
      if (this.unseen > FORGET && !hears) { this.sure = 0.4; this.turn('search'); }
      return { to: this.last, speed: PACES.chase };
    }
    if (this.mood === 'stalk') {
      // Too near, or followed long enough.
      if (this.let && sees && (d < 15 || this.time > PATIENCE)) return this.go(s.player);
      this.last = s.player;
      if (d > KEEP.far) return { to: s.player, speed: d > 60 ? PACES.catchUp : PACES.stalk * 1.6 };
      return d > KEEP.near ? { to: s.player, speed: PACES.stalk } : null;
    }
    // Searching: to the last place known, along the blood, and round about.
    const range = sightRange(s.light, s.sneaking);
    this.sure = Math.max(0, Math.min(1, this.sure + dt * (sees ? 0.5 + 2.6 * Math.max(0, 1 - d / range) : -0.12)));
    if (sees && this.sure >= 1) return this.go(s.player);
    if (hears && !sees) { this.last = s.player; this.probe = null; }
    if (this.time > SEARCH) { this.turn('stalk'); return null; }
    if (!this.probe) {
      if (Math.hypot(this.last[0] - s.x, this.last[1] - s.z) > 1.6) return { to: this.last, speed: PACES.search * 1.35 };
      this.probe = s.trail ?? this.somewhere(this.last, 5, 15);
      this.probed = 0;
      if (s.trail) this.last = s.trail;
    }
    if (this.probe) {
      this.probed += dt;
      if (Math.hypot(this.probe[0] - s.x, this.probe[1] - s.z) < 1.4 || this.probed > 7) {
        // A look round before going on.
        if (this.probed > 7 || this.random() < dt * 1.1) this.probe = s.trail ?? this.somewhere(this.last, 5, 17);
        if (this.probed > 7) this.probed = 0;
        return null;
      }
      return { to: this.probe, speed: PACES.search };
    }
    return null;
  }

  private go(at: Pt): { to: Pt; speed: number } {
    this.chase(at);
    return { to: at, speed: PACES.chase };
  }
}
