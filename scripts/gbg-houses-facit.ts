// The answers `tests/real-houses.test.ts` holds the drawn houses to: every long roof edge Göteborgs Stad has surveyed
// along the way from Centralstationen to Domkyrkan (Baskarta, CC0), as x0, z0, x1, z1 and its height over the ground, straight from the base map
// and never through `gbg-houses.ts`. `bun scripts/gbg-houses-facit.ts`, after the base map is fetched anew.
import { writeFileSync } from 'node:fs';
import { toGame } from '../src/game/city/geo';
import { baskarta, BASKARTA } from './gbg-baskarta';

const AT = ([[57.70773, 11.97319, 175], [57.70708, 11.96845, 150], [57.7065, 11.9652, 150], [57.7055, 11.9632, 110], [57.70427, 11.96363, 120]] as const).map(([a, b, r]) => [...toGame(a, b), r]);
const city = await baskarta(57.7065, 11.9685, 620);
const edges = city.edges.filter((e) => !e.canopy && Math.hypot(e.a[0] - e.b[0], e.a[1] - e.b[1]) >= 4 && AT.some(([x, z, r]) => Math.hypot((e.a[0] + e.b[0]) / 2 - x, (e.a[1] + e.b[1]) / 2 - z) < r))
  .map((e) => [...e.a, ...e.b, e.h - city.ground([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2])].map((v) => Math.round(v * 10) / 10));
writeFileSync('tests/data/real-roofs.json', `${JSON.stringify({ license: BASKARTA, format: 'bun scripts/gbg-houses-facit.ts', edges: 0 }).replace('0}', `[\n${edges.map((e) => JSON.stringify(e)).join(',\n')}\n]}`)}\n`);
console.log(edges.length, 'edges');
