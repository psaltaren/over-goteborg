// The evening look as data: what the houses, the shops and the light are like, so that another quarter can
// be given the same look, or one of its own, without new code. No three.js here: the tests read it too.

/** A house's upper storeys: which row of the facade sheet they have, and which houses get them. */
export interface FacadeStyle {
  id: 'stone' | 'brick' | 'plaster' | 'office' | 'glass';
  /** How often, among the houses it suits. */
  weight: number;
  /** The heights it suits, in meters. */
  from: number;
  to: number;
  /** The walls' colours. */
  colours: number[];
}

/** Gothenburg's inner city: stone and brick from about 1900, plaster between them, offices of the sixties and since. */
export const FACADES: FacadeStyle[] = [
  { id: 'stone', weight: 4, from: 9, to: 40, colours: [0xd9ccb0, 0xc9bda6, 0xe2d5ba, 0xb9ad98] },
  { id: 'brick', weight: 3, from: 6, to: 40, colours: [0xa2553c, 0x8e4632, 0xb5694a, 0x9c6a4c] },
  { id: 'plaster', weight: 3, from: 0, to: 26, colours: [0xe3c98c, 0xd9a98c, 0xd5d0c2, 0xc7b48e] },
  { id: 'office', weight: 2, from: 12, to: 60, colours: [0xa9a6a0, 0x8f8a84, 0xb7a58e] },
  { id: 'glass', weight: 1, from: 15, to: 90, colours: [0x7f8c98, 0x6d7a86] },
];

/** What a shop has in its windows, painted by `sheet.ts`. */
export type Goods = 'cafe' | 'clothes' | 'books' | 'flowers' | 'lamps' | 'bread' | 'records' | 'lobby';

/** The shops along the ground floors, two to a row of the sheet. No names: only the real ones have that (`osm/signs.json`). */
export const SHOPS: Array<{ goods: Goods; sign: string; light: string }> = [
  { goods: 'cafe', sign: '#ffcf8a', light: '#ffbf73' },
  { goods: 'clothes', sign: '#ff5fa8', light: '#ffe2c4' },
  { goods: 'books', sign: '#ffe08a', light: '#ffd9a0' },
  { goods: 'flowers', sign: '#8dffb0', light: '#fff0d2' },
  { goods: 'lamps', sign: '#ffd166', light: '#ffc26a' },
  { goods: 'bread', sign: '#ff9d5c', light: '#ffcb85' },
  { goods: 'records', sign: '#6fd6ff', light: '#d9c4ff' },
  { goods: 'lobby', sign: '#ffffff', light: '#ffe6bd' },
];

/** The evening's light and air, as linear colour. */
export const AIR = {
  /** The sky overhead, and where it meets the city. */
  zenith: 0x1b1638,
  horizon: 0x4c3560,
  /** What the night leaves of a wall no lamp reaches (times its own colour, over the game's night level). */
  shade: [1.0, 0.92, 1.75] as const,
  fog: { near: 45, far: 360 },
  lamp: 0xffc98a,
  shop: 0xffc27e,
};

/** The hunt's air: low cloud with the city's own light on it, colder and thicker. */
export const GRIM = {
  zenith: 0x0b0d13,
  horizon: 0x2c2926,
  shade: [0.92, 0.98, 1.18] as const,
  fog: { near: 12, far: 360 },
};

/** How often a window upstairs is lit. */
export const LIT_WINDOWS = 0.36;
