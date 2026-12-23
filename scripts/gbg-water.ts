// Where the water is in the hunt (`?jakt`): `bun scripts/gbg-water.ts`, after `gbg-walk.ts`. Every square meter of the
// canal and the harbour that lies within reach of someone knocked off the quay, as `src/game/city/hunt/water.json`, in
// the same squares and the same runs as `walk.json`. Under the bridges there is none.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Pt } from '../src/game/city/geo';
import { Ground, type WalkFile } from '../src/game/city/hunt/nav';
import { unpack, type TileFile } from '../src/game/city/tiles';
import { segmentDistance } from '../src/game/city/trackIndex';

const CITY = join(import.meta.dir, '..', 'src', 'game', 'city'), REACH = 5;
const walk = JSON.parse(readFileSync(join(CITY, 'hunt', 'walk.json'), 'utf8')) as WalkFile, ground = new Ground(walk), { x0, z0, w, h } = walk;
const wet = new Uint8Array(w * h);
for (const f of readdirSync(join(CITY, 'osm', 'tiles'))) {
  const t = JSON.parse(readFileSync(join(CITY, 'osm', 'tiles', f), 'utf8')) as TileFile, [ti, tj] = f.replace('.json', '').split('_').map(Number);
  const put = (line: Pt[]): Pt[] => line.map(([x, z]) => [x + (ti + 0.5) * 250, z + (tj + 0.5) * 250]);
  const ways = t.roads.map((r) => ({ line: put(unpack(r, 3, (r.length - 3) / 2)), h: r[1] / 20 + 0.8 }));
  for (const area of t.areas) {
    if (area[0] !== 2) continue;
    const rings: Pt[][] = [];
    for (let at = 1; at < area.length; at += 1 + 2 * area[at]) rings.push(put(unpack(area, at + 1, area[at])));
    const all = rings.flat();
    for (let i = Math.max(0, Math.floor(Math.min(...all.map((p) => p[0])) - x0)); i < Math.min(w, Math.max(...all.map((p) => p[0])) - x0); i++) for (let j = Math.max(0, Math.floor(Math.min(...all.map((p) => p[1])) - z0)); j < Math.min(h, Math.max(...all.map((p) => p[1])) - z0); j++) {
      const x = x0 + i + 0.5, z = z0 + j + 0.5;
      let inside = false;
      for (const ring of rings) for (let k = 0, l = ring.length - 1; k < ring.length; l = k++) { const [ax, az] = ring[k], [bx, bz] = ring[l]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside; }
      if (inside && !ground.kinds[i * h + j] && !ways.some((r) => r.line.some((a, k) => k > 0 && segmentDistance(x, z, r.line[k - 1], a) < r.h))) wet[i * h + j] = 1;
    }
  }
}
// Only what lies near where someone may stand; and how much of the quay has the water right at its edge.
const kept = new Uint8Array(w * h);
let edge = 0, gap = 0;
for (let i = REACH; i < w - REACH; i++) for (let j = REACH; j < h - REACH; j++) {
  if (!wet[i * h + j]) continue;
  let near = Infinity;
  for (let a = -REACH; a <= REACH; a++) for (let b = -REACH; b <= REACH; b++) if (ground.kinds[(i + a) * h + j + b]) near = Math.min(near, Math.max(Math.abs(a), Math.abs(b)));
  if (near <= REACH) kept[i * h + j] = 1;
  if (near === 1) edge++; else if (near === 2) gap++;
}
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
let runs = '';
for (let c = 0; c < kept.length;) { let n = 1; while (n < 1023 && c + n < kept.length && kept[c + n] === kept[c]) n++; const v = n * 4 + kept[c]; runs += ABC[v >> 6] + ABC[v & 63]; c += n; }
writeFileSync(join(CITY, 'hunt', 'water.json'), JSON.stringify({ runs }));
console.log({ wet: wet.reduce((a, b) => a + b, 0), kept: kept.reduce((a, b) => a + b, 0), edge, gap, bytes: runs.length, gzip: Bun.gzipSync(runs).length });
