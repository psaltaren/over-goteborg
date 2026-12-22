// The evening's errand: a parcel from Centralstationen to Domkyrkan against the clock, lost if a tram has to ring at you.
// Pure rules, no three.js; `rider.ts` shows it and the tests play it.

import { PLACES, type Pt } from '../geo';

/** Where the evening starts: on the square before Centralstationen's doors, looking the way to go (`boot.ts` has it too: this file is loaded only with the evening). */
export const START: Pt = [66, -306];
/** Well clear of the tracks: a tram ringing at someone fetching it would take it straight back. */
export const PICKUP: Pt = [72, -318];
export const GOAL: Pt = PLACES.Domkyrkan;
/** Seconds to get there: about 135 at full speed the straightest way. */
export const LIMIT = 300;
/** How near counts as there, and how long until a new parcel lies ready. */
const NEAR = 3;
const REST = 4;

export type DeliveryEvent = 'picked' | 'delivered' | 'late' | 'rung';

export class Delivery {
  state: 'waiting' | 'carrying' | 'resting' = 'waiting';
  left = LIMIT;
  private rest = 0;

  /** @param best the best time so far in seconds, or null. */
  constructor(public best: number | null = null) {}

  /** Where to go now, or null between two errands. */
  get target(): Pt | null {
    return this.state === 'waiting' ? PICKUP : this.state === 'carrying' ? GOAL : null;
  }

  /** The time a parcel just delivered took. */
  took = 0;

  update(dt: number, x: number, z: number): DeliveryEvent | null {
    if (this.state === 'resting') {
      if ((this.rest -= dt) <= 0) this.state = 'waiting';
      return null;
    }
    const [tx, tz] = this.target!;
    const there = Math.hypot(tx - x, tz - z) < NEAR;
    if (this.state === 'waiting') {
      if (!there) return null;
      this.state = 'carrying';
      this.left = LIMIT;
      return 'picked';
    }
    this.left -= dt;
    if (this.left <= 0) return this.end('late');
    if (!there) return null;
    this.took = LIMIT - this.left;
    if (this.best === null || this.took < this.best) this.best = this.took;
    return this.end('delivered');
  }

  /** A tram rang at the rider: the parcel is lost, if there was one. */
  rang(): DeliveryEvent | null {
    return this.state === 'carrying' ? this.end('rung') : null;
  }

  private end(event: DeliveryEvent): DeliveryEvent {
    this.state = 'resting';
    this.rest = REST;
    return event;
  }
}

/** Seconds as 1:05. */
export const clockOf = (seconds: number): string => `${Math.floor(Math.max(0, seconds) / 60)}:${String(Math.floor(Math.max(0, seconds) % 60)).padStart(2, '0')}`;
