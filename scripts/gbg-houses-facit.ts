// The answers `tests/real-houses.test.ts` holds the drawn houses to: every long roof edge Göteborgs Stad has surveyed
// round Drottningtorget (Baskarta, CC0), as x0, z0, x1, z1 and its height over the ground, straight from the base map
// and never through `gbg-houses.ts`. `bun scripts/gbg-houses-facit.ts`, after the base map is fetched anew.
import { writeFileSync } from 'node:fs';
import { toGame } from '../src/game/city/geo';
import { baskarta, BASKARTA } from './gbg-baskarta';

const [cx, cz] = toGame(57.70773, 11.97319);
const city = await baskarta(57.7065, 11.9685, 620);
const edges = city.edges.filter((e) => !e.canopy && Math.hypot(e.a[0] - e.b[0], e.a[1] - e.b[1]) >= 4 && Math.hypot((e.a[0] + e.b[0]) / 2 - cx, (e.a[1] + e.b[1]) / 2 - cz) < 175)
  .map((e) => [...e.a, ...e.b, e.h - city.ground([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2])].map((v) => Math.round(v * 10) / 10));
writeFileSync('tests/data/drottningtorget-roofs.json', `${JSON.stringify({ license: BASKARTA, format: 'bun scripts/gbg-houses-facit.ts', edges: 0 }).replace('0}', `[\n${edges.map((e) => JSON.stringify(e)).join(',\n')}\n]}`)}\n`);
console.log(edges.length, 'edges');
