// What each house along the way looks like, by its OSM number (a part's own number first, then its house's): after
// photographs of it from Wikimedia Commons, looked at and never copied into the game. A house without an entry takes
// its colours from the map and a facade that suits its height.

import type { Ground, Storey } from './rows';
import type { FacadeStyle } from '../evening/style';
import type { Extra } from './extras';

export interface Look {
  /** Its storeys' row, the top one's where it differs, and its ground floor's. */
  row: Storey | FacadeStyle['id'];
  top?: Storey;
  ground?: Ground;
  /** The ground floor's height and how many storeys stand over it, where the usual ones do not fit. */
  groundH?: number;
  storeys?: number;
  /** How wide a bay is, in meters. */
  bay?: number;
  /** Tints for rows painted in greys (`FacadeStyle`), and the roof. */
  colour?: number;
  roof?: number;
  /** Iron cresting along the roof, dormers in it (one each so many meters) and their colour, or neither. */
  crest?: boolean;
  dormers?: number;
  dormer?: number;
  /** What stands out from its walls. */
  extras?: Extra[];
}

/** Yellow Gothenburg brick; slate; copper gone green; black tin. */
const [YELLOW, SLATE, GREEN, TIN] = [0xcfae74, 0x9a9c98, 0x7fae98, 0x4a4d50];

const STATION: Look = { row: 'station', ground: 'stationDoors', groundH: 4.6, roof: SLATE, bay: 3.1 };
export const LOOKS: Record<number, Look> = {
  // Centralstationen of 1858 and 1923: the house on the square, its wings and corner towers, the shed behind.
  1561674703: { ...STATION, crest: true },
  1561674704: STATION, 1561674705: STATION, 1561674706: STATION, 1561674707: STATION,
  1561674702: { row: 'station', roof: SLATE, storeys: 1 },
  1561674711: { row: 'brick', colour: 0xc98d62, roof: SLATE },
  13704175: { ...STATION },
  // Centralhuset and Hyatt Place: timber between red steel, glass on top.
  13704178: { row: 'timber', top: 'redGlass', ground: 'shopfront', bay: 3.4, roof: TIN },
  1430170872: { row: 'timber', ground: 'shopfront', bay: 3.4, roof: TIN },
  // Hotel Eggers: cream plaster, green mansard with iron cresting; its glazed verandas.
  1229863: { row: 'eggers', top: 'eggersTop', ground: 'eggersArches', groundH: 4.4, storeys: 3, bay: 2.9, roof: GREEN, crest: true, extras: [
    // The attics that carry its name, the balconies on the long side, and the copper chimneys.
    { kind: 'attic', faces: [-1, 0], paint: 0xece2c8, at: 0.5, wide: 11, high: 2.1, urns: true },
    { kind: 'attic', faces: [0, -1], paint: 0xece2c8, at: 0.36, wide: 11, high: 2.1, urns: true },
    { kind: 'balconies', faces: [0, -1], paint: 0xf1e8d2, at: [0.22, 0.36, 0.5, 0.78], y: 7.8, wide: 2.6, flowers: true },
    { kind: 'balconies', faces: [-1, 0], paint: 0xf1e8d2, at: [0.5], y: 7.8, wide: 3.4 },
    { kind: 'chimneys', faces: [0, -1], paint: GREEN, at: [0.12, 0.62, 0.72, 0.92], high: 4.6, back: 3 },
    { kind: 'chimneys', faces: [-1, 0], paint: GREEN, at: [0.18, 0.85], high: 4.6, back: 3 },
  ] },
  1229863.5: { row: 'eggers', ground: 'veranda', groundH: 3.6, roof: GREEN },
  // Grand Central (2026): brick fins, and an arch in each step to the north, the largest to the east.
  23096726: { row: 'fins', ground: 'finDoors', groundH: 4.6, storeys: 4, bay: 3.4, roof: 0x5a5450, extras: [
    { kind: 'arch', faces: [-1, 0], paint: 0xb8a590, at: 0.44, wide: 19, high: 9.5 },
    { kind: 'arch', faces: [0, 1], paint: 0xb8a590, at: 0.36, wide: 8.4, high: 8.4 },
  ] },
  23096726.2: { row: 'fins', ground: 'finDoors', groundH: 4.6, storeys: 3, bay: 3.4, roof: 0x5a5450, extras: [{ kind: 'arch', faces: [0, 1], paint: 0xb8a590, at: 0.5, wide: 8.4, high: 8 }] },
  23096726.3: { row: 'fins', ground: 'finDoors', groundH: 4.6, storeys: 3, bay: 3.4, roof: 0x5a5450, extras: [{ kind: 'arch', faces: [0, 1], paint: 0xb8a590, at: 0.5, wide: 7.6, high: 7.4 }] },
  23096726.4: { row: 'fins', ground: 'finDoors', groundH: 4.6, storeys: 3, bay: 3.4, roof: 0x5a5450, extras: [{ kind: 'arch', faces: [0, 1], paint: 0xb8a590, at: 0.5, wide: 7, high: 6.8 }] },
  // The old head post office of 1925 (Clarion Hotel Post), and the hotel's tower of 2012.
  72231334: { row: 'post', top: 'postAttic', ground: 'postArches', groundH: 5.6, storeys: 3, bay: 4.2, roof: 0x4d4f4a },
  612282857: { row: 'post', top: 'postAttic', ground: 'postArches', groundH: 5.6, storeys: 3, bay: 4.2, roof: 0x4d4f4a, dormers: 9, dormer: GREEN, extras: [
    // The two portals to the square, each between pairs of giant columns, and the glass roof over the hotel's doors.
    { kind: 'columns', faces: [1, 0], paint: 0xa8875a, at: [0.07, 0.1, 0.16, 0.19], from: 2.2, to: 13, r: 0.55 },
    { kind: 'columns', faces: [1, 0], paint: 0xa8875a, at: [0.81, 0.84, 0.9, 0.93], from: 2.2, to: 13, r: 0.55 },
    { kind: 'canopy', faces: [1, 0], paint: 0x3a3c3a, at: 0.62, wide: 20, y: 3.6, out: 4 },
  ] },
  612282858: { row: 'mosaic', bay: 3, roof: TIN }, 612284057: { row: 'mosaic', bay: 3, roof: TIN },
  612284058: { row: 'mosaic', bay: 3, roof: TIN }, 612519737: { row: 'mosaic', bay: 3, roof: TIN },
  // Radisson Blu Scandinavia: pink granite with bay windows, a copper roof.
  73851090: { row: 'granite', top: 'graniteBays', ground: 'brass', groundH: 4.2, storeys: 3, bay: 3.6, roof: 0x5f8778, dormers: 7 },
  // The yellow brick house with the turrets beside it, and its neighbours down Stora Nygatan.
  83732844: { row: 'lancet', ground: 'plainDoors', groundH: 4, bay: 2.8, colour: YELLOW, roof: 0x36404c },
  1590073764: { row: 'lancet', ground: 'plainDoors', groundH: 4, bay: 2.8, colour: YELLOW, roof: 0x36404c },
  1590073765: { row: 'lancet', ground: 'plainDoors', groundH: 4, bay: 2.8, colour: YELLOW, roof: 0x36404c },
  // The small ones on the square: a kiosk and the toilets.
  1013465722: { row: 'ashlar', ground: 'shopfront', groundH: 3, roof: GREEN },
  1013465723: { row: 'ashlar', ground: 'plainDoors', groundH: 3, roof: TIN },
  // The grey stone house on Hotellplatsen, and the brick block behind it.
  83732825: { row: 'ashlar', ground: 'plainDoors', groundH: 4.4, bay: 3, roof: 0x8fb5a4 },
  1229859: { row: 'office', ground: 'shopfront', colour: 0xb98a52, roof: GREEN },
  // Nordstan's corner to the square: the red hotel with its glazed top, the white house beside it.
  1589941714: { row: 'redGlass', ground: 'shopfront', bay: 3.4, roof: 0xb4bcc2 },
  1589941723: { row: 'stone', ground: 'shopfront', colour: 0xe4e0d6, roof: 0x7a4634 },
  1589941715: { row: 'redGlass', ground: 'shopfront', bay: 3.4, roof: 0xb4bcc2 },
  26251811: { row: 'office', ground: 'shopfront', colour: 0xc9c4ba, roof: TIN },
};

/** The names on the roofs and over the doors, as they stand there: letters of their own, not the companies' marks. */
export interface Lettering { text: string; house: number; /** The way the wall faces (the wall nearest it is taken). */ faces: [number, number]; at: 'roof' | 'wall'; /** Over the street, and the letters' height. */ y?: number; h: number; colour: string; /** Lit at night. */ glow: string }
export const LETTERING: Lettering[] = [
  { text: 'CENTRALSTATION', house: 1561674703, faces: [0, -1], at: 'wall', y: 4.7, h: 1, colour: '#d9dcdc', glow: '#fff4d8' },
  { text: 'CENTRALSTATION', house: 23096726, faces: [-1, 0], at: 'wall', y: 3.6, h: 0.9, colour: '#f4f2ea', glow: '#fff8e4' },
  { text: 'HOTEL EGGERS', house: 1229863, faces: [-1, 0], at: 'roof', h: 1.15, colour: '#e2c477', glow: '#35ff86' },
  { text: 'HOTEL EGGERS', house: 1229863, faces: [0, -1], at: 'roof', h: 1.15, colour: '#e2c477', glow: '#35ff86' },
  { text: 'RADISSON BLU', house: 73851090, faces: [0, 1], at: 'roof', h: 2.1, colour: '#f4f4f2', glow: '#ffffff' },
  { text: 'GRAND HOTEL OPERA', house: 1589941714, faces: [-1, 0], at: 'roof', h: 1.7, colour: '#a83a2c', glow: '#ff5a38' },
  { text: 'CLARION HOTEL POST', house: 612282857, faces: [1, 0], at: 'wall', y: 5.4, h: 0.8, colour: '#e8d9a8', glow: '#ffe7a6' },
  { text: 'HYATT PLACE', house: 1430170872, faces: [1, 0], at: 'roof', h: 1.6, colour: '#d8dadc', glow: '#ffffff' },
  { text: 'NORDSTAN', house: 1561672016, faces: [0, -1], at: 'roof', h: 2, colour: '#c8472f', glow: '#ff5b3c' },
];
