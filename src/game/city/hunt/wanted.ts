// How badly the police want the player. What was done counts for something, and enough of it for another star, three at
// most; but only once someone tells: an officer who saw it does so at once, anyone else has to ring first and can be
// stopped. Gone again once no officer has seen the player for a while. Pure.

export type Crime = 'hit' | 'theft' | 'shots' | 'escape' | 'ran over' | 'police';
/** How much each counts. */
export const WEIGHT: Record<Crime, number> = { hit: 1, theft: 1, shots: 1, escape: 1, 'ran over': 2, police: 3 };
/** So much for the first star, the second and the third. */
export const NEEDS = [1, 3, 6] as const;
export const MOST = 3;
/** Seconds unseen until they give up. */
export const COOL = 20;
/** Seconds within which the same thing done again is the same thing. */
const SAME: Partial<Record<Crime, number>> = { 'ran over': 1.2, shots: 7 };

export class Wanted {
  heat = 0;
  /** Seconds since any of them saw the player. */
  unseen = 0;
  private time = 0;
  private readonly done = new Map<Crime, number>();

  get stars(): number { return NEEDS.filter((n) => this.heat >= n).length; }

  /** Whether this is something new, not more of the same. */
  fresh(what: Crime): boolean {
    const was = this.done.get(what);
    if (was !== undefined && this.time - was < (SAME[what] ?? 0)) return false;
    this.done.set(what, this.time);
    return true;
  }

  /** The police hear of it. True if it cost a star. */
  report(...what: Crime[]): boolean {
    const was = this.stars;
    for (const w of what) this.heat = Math.min(NEEDS[2] + 2, this.heat + WEIGHT[w]);
    this.unseen = 0;
    return this.stars > was;
  }

  get cooling(): boolean { return this.stars > 0 && this.unseen > 2.5; }

  /** True the moment they give up. */
  update(dt: number, seen: boolean): boolean {
    this.time += dt;
    if (!this.stars) return false;
    this.unseen = seen ? 0 : this.unseen + dt;
    if (this.unseen < COOL) return false;
    this.clear();
    return true;
  }

  clear(): void { this.heat = 0; this.unseen = 0; }
}

/** Seconds a call to the police takes: time to see who it is and get there. */
export const CALL = 14;

/** Someone who saw it and rings: what they have to tell, and how far they have come. One at a time. */
export class Witness<Who> {
  who: Who | null = null;
  time = 0;
  private saw: Crime[] = [];

  /** Seen by `who`; whoever is already on the phone tells of it too. */
  tell(who: Who | null, what: Crime): void {
    if (!this.who) { if (!who) return; this.who = who; this.time = 0; this.saw = []; }
    this.saw.push(what);
  }

  /** 0 to 1. */
  get done(): number { return Math.min(1, this.time / CALL); }

  /** `able` while nobody has stopped them; with the player right by them (`cowed`) they get nothing said. What they told once they have, an empty list if they never will, null meanwhile. */
  update(dt: number, able: boolean, cowed = false): Crime[] | null {
    if (!this.who) return null;
    if (!able) { this.clear(); return []; }
    this.time += cowed ? dt * 0.01 : dt;
    if (this.time < CALL) return null;
    const { saw } = this;
    this.clear();
    return saw;
  }

  clear(): void { this.who = null; this.saw = []; this.time = 0; }
}
