// First aid: a dressing in the police car, one by each of a few shop doors, some on those who carried them, and two in
// the station's hall. Taken by walking over it, by whoever needs it. Pure.

import type { Pt } from '../geo';

/** What one dressing gives, and as far as one heals by oneself. */
export const DRESSING = 45, SELF = 40;
/** Seconds until there is another at a shop. */
const AGAIN = 120;

/** Before the doors of shops on the way, a step and a half out from the wall. */
export const SHOPS: Pt[] = [[668.9, -608.4], [586.9, -452.6], [388.2, -426.2], [413.3, -342.4], [354.8, -356], [234.9, -430.8], [200.6, -352.2], [215.8, -185.6], [42.5, -253.2], [2.1, -287.1]];
/** In the station's hall, below. */
export const HALL: Pt[] = [[44, -14.5], [78, 9]];

interface Kit { x: number; z: number; shop: boolean; gone: number }

export class Aid {
  readonly kits: Kit[];
  /** Killed since the last one that carried any. */
  private dry = 0;

  constructor(always: Pt[] = SHOPS, private readonly random: () => number = Math.random) { this.kits = always.map(([x, z]) => ({ x, z, shop: true, gone: 0 })); }

  put(x: number, z: number, shop = false): void {
    // Those dropped in the street are not kept for ever.
    const loose = this.kits.filter((k) => !k.shop);
    if (loose.length > 9) this.kits.splice(this.kits.indexOf(loose[0]), 1);
    this.kits.push({ x, z, shop, gone: 0 });
  }

  /** One of them is done with there: some carried a dressing, more often when it is needed, and never too seldom. */
  killed(x: number, z: number, health: number): boolean {
    this.dry++;
    if (this.random() > (health < 45 ? 0.3 : 0.1) && this.dry < 8) return false;
    this.dry = 0;
    this.put(x, z);
    return true;
  }

  /** What the player's health is raised by this frame. */
  update(dt: number, at: Pt, health: number, up: boolean): number {
    for (const k of this.kits) k.gone = Math.max(0, k.gone - dt);
    if (!up || health > 97) return 0;
    const i = this.kits.findIndex((k) => k.gone <= 0 && Math.hypot(k.x - at[0], k.z - at[1]) < 1.15);
    if (i < 0) return 0;
    if (this.kits[i].shop) this.kits[i].gone = AGAIN; else this.kits.splice(i, 1);
    return DRESSING;
  }

  clear(): void { for (let i = this.kits.length - 1; i >= 0; i--) if (!this.kits[i].shop) this.kits.splice(i, 1); else this.kits[i].gone = 0; }
}
