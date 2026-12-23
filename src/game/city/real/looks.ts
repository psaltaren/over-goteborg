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
  /** The ground floor's, where it is another. */
  groundColour?: number;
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
    { kind: 'arch', faces: [-1, 0], paint: 0xd2c0a2, at: 0.44, wide: 19, high: 9.5 },
    { kind: 'arch', faces: [0, 1], paint: 0xd2c0a2, at: 0.36, wide: 8.4, high: 8.4 },
  ] },
  23096726.2: { row: 'fins', ground: 'finDoors', groundH: 4.6, storeys: 3, bay: 3.4, roof: 0x5a5450, extras: [
    { kind: 'arch', faces: [0, 1], paint: 0xd2c0a2, at: 0.5, wide: 8.4, high: 8 },
    { kind: 'arch', faces: [0, -1], paint: 0xd2c0a2, at: 0.744, wide: 7.6, high: 7 },
  ] },
  23096726.3: { row: 'fins', ground: 'finDoors', groundH: 4.6, storeys: 3, bay: 3.4, roof: 0x5a5450, extras: [{ kind: 'arch', faces: [0, 1], paint: 0xd2c0a2, at: 0.5, wide: 7.6, high: 7.4 }] },
  23096726.4: { row: 'fins', ground: 'finDoors', groundH: 4.6, storeys: 3, bay: 3.4, roof: 0x5a5450, extras: [{ kind: 'arch', faces: [0, 1], paint: 0xd2c0a2, at: 0.5, wide: 7, high: 6.8 }] },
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
  // Nordstan to Brunnsparken, from the east: sand-coloured stone with wide panes, the glass over the doors, more of the
  // stone, brown brick, white piers, and yellow brick at the corner to Östra Hamngatan.
  1561672016: { row: 'grid', ground: 'shopfront', colour: 0xd8c9a8, roof: TIN, bay: 5 },
  1561672006: { row: 'grid', ground: 'shopfront', colour: 0xd8c9a8, roof: TIN, bay: 5 },
  1561672004: { row: 'glass', ground: 'shopfront', colour: 0x7f97a4, roof: 0xb4bcc2 },
  232420026: { row: 'office', ground: 'shopfront', colour: 0x8f6e54, roof: GREEN },
  232420025: { row: 'grid', ground: 'shopfront', colour: 0xe9e7e2, roof: TIN, bay: 4 },
  232420031: { row: 'office', ground: 'shopfront', colour: 0xc9a662, roof: GREEN },
  232420028: { row: 'office', ground: 'shopfront', colour: 0xc9a662, roof: GREEN },
  // To the east brown brick between pale bands, and the offices over the streets inside.
  1561672002: { row: 'office', ground: 'shopfront', colour: 0x8c6248, roof: TIN },
  1561672001: { row: 'office', ground: 'shopfront', colour: 0x8c6248, roof: TIN },
  1561672014: { row: 'office', colour: 0x9a8f82, roof: TIN }, 1561672007: { row: 'office', colour: 0xb39a78, roof: TIN },
  // Arkaden: thin yellow slabs, narrow windows, a steep roof of red-brown tin over dark shops.
  83732856: { row: 'slab', ground: 'shopfront', groundH: 4.6, colour: 0xd8bf8c, roof: 0x7d3f2f, bay: 2.6 },
  // The corner to Östra Larmgatan in yellow-brown sandstone, and the dark one beside it.
  44500667: { row: 'bowed', ground: 'arcade', groundH: 5, colour: 0xc29a5c, roof: 0x5f5a58, bay: 3.6 },
  83732826: { row: 'grid', ground: 'shopfront', colour: 0x5a5c5e, roof: TIN, bay: 3.6 },

  // Södra Hamngatan along the canal, from Östra Hamngatan west. Peach plaster over arches, its roof far out over it.
  2124185: { row: 'classic', ground: 'arcade', groundH: 5, colour: 0xe0ad86, roof: 0x4b5054, bay: 3.2 },
  2124186: { row: 'classic', ground: 'rustic', groundH: 4, storeys: 2, colour: 0xe6bd62, roof: GREEN, bay: 3, extras: [
    // Frimurarehuset: half columns over the ground floor, a railing along the roof.
    { kind: 'columns', faces: [0, 1], paint: 0xefe0b6, at: [0.2, 0.32, 0.44, 0.56, 0.68, 0.8], from: 4, to: 10.6, r: 0.32 },
  ] },
  2124187: { row: 'classic', ground: 'shopfront', groundH: 4.2, storeys: 2, colour: 0xeadfc4, roof: 0x4a4644, bay: 3, dormers: 5 },
  158623438: { row: 'bowed', ground: 'arcade', groundH: 5, colour: 0xc5a878, roof: 0x3d4a53, bay: 3.2, extras: [{ kind: 'balustrade', faces: [0, 1], paint: 0xcdb48a, high: 0.9, every: 6 }] },
  158623439: { row: 'plaster', ground: 'rustic', colour: 0xd9cdb4, roof: GREEN },
  // Nummer 25 in pale plaster under red tiles, and the brown stone corner with its rows of arches.
  158623435: { row: 'classic', ground: 'shopfront', groundH: 4.2, storeys: 2, colour: 0xeeeae0, roof: 0x8f4a3a, bay: 3.2, dormers: 7 },
  83739561: { row: 'bowed', ground: 'arcade', groundH: 4.6, colour: 0x96836c, roof: 0x6b5a50, bay: 3 },
  2122303: { row: 'classic', ground: 'shopfront', colour: 0xcfc3a8, roof: GREEN },
  83739494: { row: 'bowed', top: 'classic', ground: 'arcade', groundH: 4.6, colour: 0x9d978d, roof: 0x7f9d90, bay: 3.2 },
  // The bank palace: pale sandstone, a curved gable with an oval in it, three chimneys of brick.
  83739558: { row: 'classic', ground: 'rustic', groundH: 4.2, storeys: 3, colour: 0xc9c2b2, roof: 0x7a5f58, bay: 2.9, extras: [
    { kind: 'pediment', faces: [0, 1], paint: 0xd2cbbb, at: 0.5, wide: 11, high: 2.6, curved: true },
    { kind: 'balconies', faces: [0, 1], paint: 0xc9c2b2, at: [0.5], y: 8.4, wide: 3 },
    { kind: 'chimneys', faces: [0, 1], paint: 0xa3563c, at: [0.12, 0.5, 0.88], high: 5.4, back: 4 },
  ] },
  // Grey stone with a bay at either end, a green roof.
  83739524: { row: 'classic', ground: 'rustic', groundH: 4.4, storeys: 3, colour: 0xb9afa4, roof: 0x7fa595, bay: 3.2, extras: [
    { kind: 'balustrade', faces: [0, 1], paint: 0xb3aa9e, high: 0.8, every: 8 },
  ] },
  83739524.1: { row: 'classic', ground: 'shopfront', colour: 0xc4b9a6, roof: 0x7fa595 },
  // Chalmerska huset: cream plaster, eight half columns two storeys high, green copper.
  5623934: { row: 'classic', ground: 'rustic', groundH: 4.4, storeys: 2, colour: 0xf4e6bc, roof: GREEN, bay: 2.7, extras: [
    { kind: 'columns', faces: [0, 1], paint: 0xb39d78, at: [0.22, 0.3, 0.38, 0.46, 0.54, 0.62, 0.7, 0.78], from: 4.4, to: 11.4, r: 0.36 },
    { kind: 'chimneys', faces: [0, 1], paint: 0xd9c184, at: [0.25, 0.75], high: 4.4, back: 5 },
  ] },
  // Skandiahuset on the corner: six storeys of grey stone over its arches, the top one arched, a tent of copper with a turret.
  83739565: { row: 'stone', top: 'bowed', ground: 'arcade', groundH: 4.6, storeys: 6, colour: 0xc6c1b8, roof: GREEN, bay: 3, dormers: 3.2, extras: [{ kind: 'balustrade', faces: [0, 1], paint: 0xc6c1b8, high: 0.9, every: 4 }, { kind: 'balustrade', faces: [1, 0], paint: 0xc6c1b8, high: 0.9, every: 4 }] },
  206377401: { row: 'stone', ground: 'arcade', groundH: 4.6, storeys: 3, colour: 0xc9a598, roof: 0x728081, bay: 3, extras: [{ kind: 'balustrade', faces: [1, 0], paint: 0xc9a598, high: 0.9, every: 4 }] },

  // Gustaf Adolfs torg. Börsen: white, its columns and balcony in the middle, arches over and under.
  73850681: { row: 'bowed', ground: 'arcade', groundH: 5.4, storeys: 2, colour: 0xf2f0ea, groundColour: 0xe6e3da, roof: 0x8fb0a2, bay: 3.4, extras: [
    { kind: 'balconies', faces: [0, -1], paint: 0xf2f0ea, at: [0.5], y: 5.6, wide: 16 },
    { kind: 'columns', faces: [0, -1], paint: 0xf2f0ea, at: [0.24, 0.345, 0.45, 0.55, 0.655, 0.76], from: 5.6, to: 14.2, r: 0.4 },
    { kind: 'balustrade', faces: [0, -1], paint: 0xf2f0ea, high: 1.1, every: 5 },
  ] },
  183924441: { row: 'classic', ground: 'rustic', groundH: 4.2, storeys: 2, colour: 0xf0d58c, roof: 0x3f4246, bay: 3, extras: [{ kind: 'pediment', faces: [0, -1], paint: 0xf0d58c, at: 0.5, wide: 7, high: 2.2, curved: true }] },
  183924437: { row: 'classic', ground: 'rustic', groundH: 3.9, storeys: 2, colour: 0xe6dfcf, roof: 0x3f4246, bay: 3 },
  183924436: { row: 'plaster', ground: 'rustic', colour: 0xe0c98c, roof: 0x7a4634 },
  2416398: { row: 'office', ground: 'rustic', colour: 0xc58a5e, roof: TIN },
  // Rådhuset: yellow over a pale ground floor, the front of pilasters under its gable, a porch of columns.
  2416394: { row: 'classic', ground: 'rustic', groundH: 5, storeys: 2, colour: 0xf6e2ae, groundColour: 0xeee6d4, roof: 0x3f4246, bay: 3.1, extras: [
    { kind: 'columns', faces: [-1, 0], paint: 0xe9e0cc, at: [0.33, 0.4, 0.47, 0.53, 0.6, 0.67], from: 5.4, to: 14.6, r: 0.42, square: true },
    { kind: 'pediment', faces: [-1, 0], paint: 0xeadcb8, at: 0.5, wide: 17.5, high: 3, over: 15.9 },
    { kind: 'canopy', faces: [-1, 0], paint: 0xe9e0cc, at: 0.5, wide: 13, y: 4.6, out: 2.4 },
    { kind: 'columns', faces: [-1, 0], paint: 0xe9e0cc, at: [0.36, 0.43, 0.5, 0.57, 0.64], from: 0, to: 4.6, r: 0.36 },
  ] },
  // Tyska kyrkan of yellow brick: the nave's tall windows, the tower.
  37648189: { row: 'church', storeys: 1, colour: 0xe0bd6c, roof: 0x9db3a6, bay: 5.2 },
  1356517608: { row: 'lancet', storeys: 5, colour: 0xc7a564, roof: 0x9db3a6, bay: 5 },
  // Sahlgrenska huset beside it, and Ostindiska huset: brick with small-paned windows, white stone round the middle.
  72055053: { row: 'sashes', ground: 'rustic', groundH: 3.9, storeys: 3, colour: 0xc9a765, groundColour: 0xc2ad86, roof: 0x3c3f42, bay: 3, extras: [
    { kind: 'attic', faces: [0, -1], paint: 0x2f3234, at: 0.5, wide: 9, high: 1.3, urns: true },
    { kind: 'chimneys', faces: [0, -1], paint: 0x3a3c3c, at: [0.28, 0.72], high: 4.4, back: 3.5 },
  ] },
  1136809: { row: 'sashes', ground: 'arcade', groundH: 4, storeys: 3, colour: 0xb39460, groundColour: 0xa98d5f, roof: 0x8fb8a6, bay: 3.2, extras: [
    { kind: 'pediment', faces: [0, -1], paint: 0xd9d2c2, at: 0.5, wide: 19, high: 4.4 },
    { kind: 'columns', faces: [0, -1], paint: 0xd9d2c2, at: [0.375, 0.625], from: 0, to: 12.6, r: 0.5, square: true },
  ] },
  // The white palace on Norra Hamngatan's corner, with its long balcony.
  183618954: { row: 'classic', ground: 'rustic', groundH: 4.2, storeys: 3, colour: 0xeae5d8, groundColour: 0xb5aa98, roof: 0x7fae98, bay: 3.2, extras: [{ kind: 'balconies', faces: [0, -1], paint: 0xb5aa98, at: [0.5], y: 4.6, wide: 9 }] },

  // Domkyrkan (1815): pale yellow brick, tall arched windows, the porch of four columns to the west.
  24059735: { row: 'church', storeys: 1, colour: 0xeed79c, roof: 0x8fb5a6, bay: 6 },
  232120023: { row: 'sashes', storeys: 1, colour: 0xf2dca2, roof: GREEN, bay: 3 },
  232120028: { row: 'sashes', storeys: 3, colour: 0xf2dca2, roof: 0x8fb5a6, bay: 5.2, extras: [
    { kind: 'columns', faces: [1, 0], paint: 0xf4e8c6, at: [0.29, 0.4, 0.6, 0.71], from: 0, to: 11.2, r: 0.72 },
    { kind: 'pediment', faces: [1, 0], paint: 0xf4e8c6, at: 0.5, wide: 15, high: 3, over: 12 },
    { kind: 'arch', faces: [1, 0], paint: 0xd9c79c, at: 0.5, wide: 2.8, high: 6 },
  ] },
  232120024: { row: 'lancet', storeys: 5, colour: 0xe0c68e, roof: GREEN, bay: 4.4 },

  // Västra Hamngatan's east side: Antikhallarna with its rows of arches, the white corner over Drottninggatan.
  83739521: { row: 'bowed', top: 'classic', ground: 'arcade', groundH: 4.6, storeys: 3, colour: 0xe8d49c, roof: 0x9db3a6, bay: 3 },
  2122266: { row: 'classic', ground: 'rustic', groundH: 4, storeys: 3, colour: 0xf0eee8, groundColour: 0xe6e3da, roof: GREEN, bay: 3.2 },
  83739527: { row: 'classic', ground: 'shopfront', groundH: 4.2, storeys: 3, colour: 0xece4cc, roof: GREEN, bay: 3.2 },
  83739554: { row: 'plaster', ground: 'shopfront', colour: 0xe0d2ae, roof: GREEN }, 2122270: { row: 'classic', ground: 'shopfront', colour: 0xd9c9a4, roof: 0x9db3a6 },
  // Ströms at Kungsgatan: white bands of the fifties, a green top.
  85144769: { row: 'office', ground: 'shopfront', groundH: 4.2, storeys: 5, colour: 0xf4f3ee, roof: 0x7fa595, dormers: 2.4 }, 158418814: { row: 'office', ground: 'shopfront', colour: 0xe9e8e2, roof: 0x7fa595 },
  158418833: { row: 'office', ground: 'shopfront', colour: 0xb9b6ae, roof: TIN },
  // Its west side. Sveahuset (Elite Plaza): grey-brown stone, round-headed windows, a heavy cornice.
  9552812: { row: 'bowed', ground: 'arcade', groundH: 5, storeys: 4, colour: 0xb09f8b, roof: 0xafc5bd, bay: 3.4 },
  9552812.2: { row: 'bowed', ground: 'arcade', groundH: 4.6, storeys: 2, colour: 0xb09f8b, roof: 0xafc5bd, bay: 3.4 },
  // Nummer 5 in cream with dormers in a tin roof, and the red sandstone with its curved gable.
  85144085: { row: 'classic', ground: 'shopfront', groundH: 4.2, storeys: 3, colour: 0xefebe0, roof: 0x8e9aa0, bay: 3.2, dormers: 4 },
  149980419: { row: 'classic', ground: 'shopfront', groundH: 4.4, storeys: 3, colour: 0xc58d78, roof: 0x7a9c90, bay: 3.2, dormers: 6, extras: [{ kind: 'pediment', faces: [-1, 0], paint: 0xc58d78, at: 0.5, wide: 14, high: 4.2, curved: true }] },
  85144059: { row: 'classic', ground: 'shopfront', groundH: 4.2, storeys: 2, colour: 0xece8e0, roof: 0x70787b, bay: 3 },
  // The white bank with its curved gables at Kyrkogatan, and the yellow house on Kungsgatan's corner.
  1270704: { row: 'plaster', ground: 'shopfront', colour: 0xe9e8ec, roof: 0x5d6064, extras: [{ kind: 'pediment', faces: [-1, 0], paint: 0xe9e8ec, at: 0.5, wide: 8, high: 4, curved: true }] },
  1270702: { row: 'classic', ground: 'shopfront', groundH: 4.4, storeys: 3, colour: 0xe9d58e, roof: 0x8f4a3a, bay: 3.2 },
  1270702.11: { row: 'classic', ground: 'shopfront', groundH: 4.2, storeys: 2, colour: 0xe9d58e, roof: 0x8f4a3a, bay: 3.2 },
};

/** The names on the roofs and over the doors, as they stand there: letters of their own, not the companies' marks. */
export interface Lettering { text: string; house: number; /** The way the wall faces (the wall nearest it is taken). */ faces: [number, number]; at: 'roof' | 'wall'; /** Its middle as a share of the wall, where that is not the wall's own. */ along?: number; /** Over the street, and the letters' height. */ y?: number; h: number; colour: string; /** Lit at night. */ glow: string }
export const LETTERING: Lettering[] = [
  { text: 'CENTRALSTATION', house: 1561674703, faces: [0, -1], at: 'wall', y: 4.7, h: 1, colour: '#d9dcdc', glow: '#fff4d8' },
  { text: 'CENTRALSTATION', house: 23096726, faces: [-1, 0], at: 'wall', along: 0.44, y: 10.9, h: 1.2, colour: '#f4f2ea', glow: '#fff8e4' },
  { text: 'HOTEL EGGERS', house: 1229863, faces: [-1, 0], at: 'roof', h: 1.15, colour: '#e2c477', glow: '#35ff86' },
  { text: 'HOTEL EGGERS', house: 1229863, faces: [0, -1], at: 'roof', h: 1.15, colour: '#e2c477', glow: '#35ff86' },
  { text: 'RADISSON BLU', house: 73851090, faces: [0, 1], at: 'roof', h: 2.1, colour: '#f4f4f2', glow: '#ffffff' },
  { text: 'GRAND HOTEL OPERA', house: 1589941714, faces: [-1, 0], at: 'roof', h: 1.7, colour: '#a83a2c', glow: '#ff5a38' },
  { text: 'CLARION HOTEL POST', house: 612282857, faces: [1, 0], at: 'wall', y: 5.4, h: 0.8, colour: '#e8d9a8', glow: '#ffe7a6' },
  { text: 'HYATT PLACE', house: 1430170872, faces: [1, 0], at: 'roof', h: 1.6, colour: '#d8dadc', glow: '#ffffff' },
  { text: 'NORDSTAN', house: 1561672004, faces: [0, -1], at: 'wall', y: 9, h: 1.3, colour: '#c8303a', glow: '#ff3d4a' },
  { text: 'HUFVUDSTADEN', house: 1561672002, faces: [-1, 0], at: 'wall', y: 4.6, h: 0.9, colour: '#e8e4da', glow: '#fff4dc' },
  { text: 'ARKADEN', house: 1590072407, faces: [1, 0], at: 'wall', y: 4.8, h: 1, colour: '#f4f2ea', glow: '#ffffff' },
  { text: 'GÖTEBORGS PANTBANK', house: 83739561, faces: [-1, 0], at: 'wall', y: 5, h: 0.6, colour: '#e2c477', glow: '#ffdf96' },
  { text: 'GÖTEBORGS MUSEUM', house: 1136809, faces: [0, -1], at: 'wall', y: 12.4, h: 0.75, colour: '#3a362f', glow: '#e8d8b0' },
  { text: 'SKANDIA', house: 83739565, faces: [1, 0], at: 'wall', y: 5.2, h: 0.8, colour: '#e2d8bc', glow: '#ffe9b8' },
  { text: 'STRÖMS', house: 85144769, faces: [1, 0], at: 'wall', y: 4.4, h: 1, colour: '#3a2f2a', glow: '#fff4dc' },
  { text: 'ELITE PLAZA HOTEL', house: 9552812, faces: [-1, 0], at: 'wall', y: 5.2, h: 0.7, colour: '#e2c477', glow: '#ffdf96' },
];
