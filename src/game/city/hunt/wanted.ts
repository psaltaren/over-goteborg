// How badly the police want the player: a star for each thing done, three at most, gone again once nobody has seen them
// for a while. Pure.

export type Crime = 'hit' | 'ran over' | 'theft' | 'police';
const STARS: Record<Crime, number> = { hit: 1, 'ran over': 1, theft: 1, police: 2 };
export const MOST = 3;
/** Seconds unseen until they give up. */
export const COOL = 20;

export class Wanted {
  stars = 0;
  /** Seconds since any of them saw the player. */
  unseen = 0;
  private since = 99;

  /** Something done; two within a moment (two people under the same car) count once. True if it cost a star. */
  crime(what: Crime): boolean {
    if (this.since < 1.2) return false;
    this.since = 0;
    this.unseen = 0;
    const was = this.stars;
    this.stars = Math.min(MOST, this.stars + STARS[what]);
    return this.stars > was;
  }

  get cooling(): boolean { return this.stars > 0 && this.unseen > 2.5; }

  /** True the moment they give up. */
  update(dt: number, seen: boolean): boolean {
    this.since += dt;
    if (!this.stars) return false;
    this.unseen = seen ? 0 : this.unseen + dt;
    if (this.unseen < COOL) return false;
    this.clear();
    return true;
  }

  clear(): void { this.stars = 0; this.unseen = 0; }
}
