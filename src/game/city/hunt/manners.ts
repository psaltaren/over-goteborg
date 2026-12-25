// How people in the street behave when nothing chases them: who has an umbrella and who a telephone, two who walk side
// by side, and what somebody does when there is a fight going on. Pure.

import type { Pt } from '../geo';

export type Carries = 'umbrella' | 'phone' | 'nothing';
/** In the rain about half are under an umbrella; most of the others have a telephone they look at now and then. */
export function carries(rain: boolean, chance: number): Carries {
  if (rain && chance < 0.5) return 'umbrella';
  return chance < 0.88 ? 'phone' : 'nothing';
}

/** How near a fight people stay to look at it, and where it is felt to be too near (m). */
export const RING = { near: 5, far: 10.5, scared: 3.2, sees: 22 };
export type Reaction = 'flees' | 'films' | 'watches' | null;
/** What someone `far` off does about a fight. */
export function reaction(far: number, phone: boolean, chance: number): Reaction {
  if (far > RING.sees) return null;
  if (far < RING.scared || chance < 0.3) return 'flees';
  return phone && chance < 0.75 ? 'films' : 'watches';
}

/** Which way one who watches goes: nearer (1), off (-1), or stays. */
export const keeps = (far: number): number => (far < RING.near ? -1 : far > RING.far ? 1 : 0);

/** How far apart two walk who belong together. */
export const BESIDE = 0.66;
/** Where the second of two should be, `side` 1 or -1, and how fast to go to be there: ahead of the place, so that nobody runs into their own goal. */
export function beside(lead: { x: number; z: number; yaw: number; speed: number }, side: number, x: number, z: number): { spot: Pt; to: Pt; speed: number; off: number } {
  const sin = Math.sin(lead.yaw), cos = Math.cos(lead.yaw), sx = lead.x + cos * side * BESIDE, sz = lead.z - sin * side * BESIDE;
  const dx = sx - x, dz = sz - z, along = dx * sin + dz * cos, ahead = Math.min(1.4, lead.speed);
  return { spot: [sx, sz], to: [sx + sin * ahead, sz + cos * ahead], speed: Math.max(0, Math.min(4.6, lead.speed + along * 1.3)), off: Math.hypot(dx, dz) };
}
