// The evening look as data: what the houses, the shops, the signs and the light are like, so that another quarter can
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

/** The shops along the ground floors, two to a row of the sheet. The names are made up. */
export const SHOPS: Array<{ name: string; goods: Goods; sign: string; light: string }> = [
  { name: 'Kanalkaffe', goods: 'cafe', sign: '#ffcf8a', light: '#ffbf73' },
  { name: 'Regn & Rock', goods: 'clothes', sign: '#ff5fa8', light: '#ffe2c4' },
  { name: 'Bok & Blad', goods: 'books', sign: '#ffe08a', light: '#ffd9a0' },
  { name: 'Blomsterboden', goods: 'flowers', sign: '#8dffb0', light: '#fff0d2' },
  { name: 'Lampglädje', goods: 'lamps', sign: '#ffd166', light: '#ffc26a' },
  { name: 'Bröd & Smör', goods: 'bread', sign: '#ff9d5c', light: '#ffcb85' },
  { name: 'Skivstället', goods: 'records', sign: '#6fd6ff', light: '#d9c4ff' },
  { name: '', goods: 'lobby', sign: '#ffffff', light: '#ffe6bd' },
];

/** A neon sign: letters on a wall (`wall`), standing out from it (`blade`), or on the edge of the roof (`roof`). */
export interface NeonSign {
  text: string;
  /** Where it hangs: x, z, the way its wall faces (nx, nz), and the wall's height (`scripts/evening-signs.ts` finds them). */
  at: [number, number, number, number, number];
  kind: 'wall' | 'blade' | 'roof';
  colour: string;
  /** A second colour: its frame or its second line. */
  accent: string;
  /** Flickers now and then, unless the player asked for less motion. */
  flickers?: boolean;
}

/** The signs of Brunnsparken, all made up. */
export const SIGNS: NeonSign[] = [
  { text: 'GÖTEBORG', at: [395.7, -428.4, -0.02, 1, 15.5], kind: 'roof', colour: '#ff3d5a', accent: '#ff8fa0' },
  { text: 'HOTELL KANALEN', at: [462.1, -290.0, 0.029, -1, 18], kind: 'roof', colour: '#54d8ff', accent: '#b6f0ff' },
  { text: 'NATTKAFÉ', at: [385.7, -354.9, 0.025, -1, 34.5], kind: 'wall', colour: '#ffb347', accent: '#ff5a36' },
  { text: 'BIOGRAF', at: [350.5, -355.5, -0.012, -1, 34.5], kind: 'blade', colour: '#ff4fa3', accent: '#ffd166' },
  { text: 'JAZZ', at: [402.0, -354.5, 0.025, -1, 34.5], kind: 'blade', colour: '#7c6bff', accent: '#57e0ff', flickers: true },
  { text: 'RÄKOR', at: [353.9, -429.2, -0.016, 1, 15.5], kind: 'wall', colour: '#ff6f59', accent: '#8ff5ff' },
  { text: 'HOTELL', at: [447.7, -435.7, -1, -0.026, 18], kind: 'blade', colour: '#ff3d4f', accent: '#ffe3a3' },
  { text: 'SPELHALL', at: [463.3, -427.3, -0.027, 1, 18], kind: 'wall', colour: '#5cffb1', accent: '#ff5fd0', flickers: true },
  { text: 'RAMEN', at: [372.3, -428.9, -0.016, 1, 15.5], kind: 'blade', colour: '#ff5a36', accent: '#fff0c2' },
  { text: 'RADIO & TV', at: [445.9, -290.5, 0.029, -1, 18], kind: 'wall', colour: '#67c8ff', accent: '#ffffff' },
  { text: 'BAR', at: [308.4, -356.1, 0.023, -1, 34.5], kind: 'blade', colour: '#ffd23f', accent: '#ff4f7b' },
  { text: 'DANS', at: [298.2, -390.7, 1, 0.025, 13], kind: 'wall', colour: '#e36bff', accent: '#ffd9ff' },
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

/** How often a window upstairs is lit. */
export const LIT_WINDOWS = 0.36;
