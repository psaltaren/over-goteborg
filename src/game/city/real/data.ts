// The houses that are drawn as they stand (Centralstationen to Domkyrkan), as `scripts/gbg-houses.ts` writes them into
// the squares' files. No three.js here: the scripts and tests read it.

import type { Pt } from '../geo';

/** The roof over a part: flat, or pitched one of three ways. */
export const ROOF = { flat: 0, gabled: 1, hipped: 2, mansard: 3 } as const;
export type RoofForm = (typeof ROOF)[keyof typeof ROOF];

/** One part of a house: a ring of walls with one roof. Lengths in decimeters. */
export interface HousePart {
  /** Its OSM number (the house's own where it has no parts), for its look (`looks.ts`). */
  id: number;
  /** The ring from the square's middle, packed: walls face out, to the left of each side's way round. */
  r: number[];
  /** The eaves and the top over the street, and where the part starts (over a roof). */
  e: number;
  t: number;
  m: number;
  f: RoofForm;
  /** Where each side's wall starts, over the street: higher where it stands against another part. */
  b: number[];
  /** The walls' and the roof's colours, where the map has them. */
  c: number | null;
  k: number | null;
}

export interface House {
  id: number;
  name?: string;
  parts: HousePart[];
}

/** A ring packed as the squares' files have their lists: decimeters, each corner from the one before. */
export function packRing(ring: Pt[]): number[] {
  let [px, pz] = [0, 0];
  return ring.flatMap(([x, z]) => {
    const [a, b] = [Math.round(x * 10), Math.round(z * 10)];
    const d = [a - px, b - pz];
    [px, pz] = [a, b];
    return d;
  });
}
