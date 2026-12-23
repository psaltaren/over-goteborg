// What the police are trained for: a hold that is hard to get out of, and blows that do not all land. Pure.

import type { Blow } from './swing';

/** Seconds a hold lasts before the cuffs are on: by one of them, and with another beside. */
export const LONG = { one: 4.5, two: 3 } as const;

/** Held by the arm: every jerk loosens it, and it closes again, faster than any other hand's. */
export class Cuffs {
  hold = 1;
  time = 0;
  /** `spent`: without the breath for it a jerk does half. */
  jerk(two: boolean, spent: boolean): void { this.hold -= (two ? 0.075 : 0.15) * (spent ? 0.5 : 1); }
  update(dt: number, two: boolean): 'loose' | 'lost' | null {
    // With another beside it goes faster from then on.
    this.time += dt * (two ? LONG.one / LONG.two : 1);
    if (this.hold <= 0) return 'loose';
    this.hold = Math.min(1, this.hold + dt * (two ? 0.4 : 0.26));
    return this.time > LONG.one ? 'lost' : null;
  }
}

const TURNS: Record<Blow | 'punch', number> = { punch: 0.5, left: 0.5, right: 0.5, sweep: 0.7, stab: 0.35, over: 0.3, leap: 0.3, finish: 0 };

/** What an officer does about a blow: turns it with the baton, steps out of a low one, or takes it. Never when thrown off guard or struck from behind. */
export function answers(blow: Blow | 'punch', now: { open: boolean; behind: boolean }, random: () => number = Math.random): 'turned' | 'stepped' | null {
  if (now.open || now.behind || random() >= TURNS[blow]) return null;
  return blow === 'sweep' ? 'stepped' : 'turned';
}

/** How fast they run, and what a blow of the baton costs. */
export const CHASE = [0, 5.7, 5.7, 6.5] as const;
export const BATON = 15;
