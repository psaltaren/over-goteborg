// The storeys drawn after the city's own houses, each a row of the facade sheet (`sheet.ts` paints them). No three.js here.

/** Upper storeys, after `FACADES` on the sheet. */
export const STOREYS = ['station', 'post', 'postAttic', 'mosaic', 'eggers', 'eggersTop', 'granite', 'graniteBays', 'timber', 'redGlass', 'ashlar', 'lancet', 'fins', 'classic', 'bowed', 'slab', 'grid', 'sashes', 'church'] as const;
/** Ground floors, after `SHOPS` on the sheet: lit all evening. */
export const GROUNDS = ['stationDoors', 'postArches', 'eggersArches', 'brass', 'shopfront', 'plainDoors', 'veranda', 'finDoors', 'rustic', 'arcade'] as const;
/** The rows painted in greys, which take the house's own colour. */
export const GREYS: readonly string[] = ['lancet', 'classic', 'bowed', 'slab', 'grid', 'sashes', 'church', 'rustic', 'arcade'];
export type Storey = (typeof STOREYS)[number];
export type Ground = (typeof GROUNDS)[number];
/** Where the glass sits in a bay, for the windows lit at night: from the left, from the right, from below and to the top, as shares of it. */
export const GLASS_AT: Record<Storey, [number, number, number, number]> = {
  station: [0.2, 0.8, 0.22, 0.6], post: [0.3, 0.7, 0.24, 0.72], postAttic: [0.34, 0.66, 0.3, 0.66], mosaic: [0.1, 0.62, 0.2, 0.8],
  eggers: [0.31, 0.69, 0.14, 0.76], eggersTop: [0.22, 0.78, 0.2, 0.72], granite: [0.28, 0.72, 0.26, 0.76], graniteBays: [0.18, 0.82, 0.2, 0.8],
  timber: [0.16, 0.42, 0.14, 0.82], redGlass: [0.08, 0.92, 0.3, 0.86], ashlar: [0.28, 0.72, 0.2, 0.78], lancet: [0.3, 0.7, 0.16, 0.78],
  fins: [0.14, 0.4, 0.14, 0.9], classic: [0.3, 0.7, 0.2, 0.78], bowed: [0.3, 0.7, 0.18, 0.62], slab: [0.36, 0.64, 0.2, 0.82], grid: [0.1, 0.9, 0.3, 0.82],
  sashes: [0.31, 0.69, 0.24, 0.74], church: [0.34, 0.66, 0.2, 0.6],
};
