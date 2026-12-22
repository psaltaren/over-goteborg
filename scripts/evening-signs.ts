// Where the evening's neon signs can hang: the walls seen from around Brunnsparken, for `SIGNS` in
// `src/game/city/evening/style.ts`. `bun scripts/evening-signs.ts` prints them, to be pasted there when the map changes.

import { readdirSync, readFileSync } from 'node:fs';
import { PLACES, type Pt } from '../src/game/city/geo';
import { unpack, type TileFile } from '../src/game/city/tiles';

const DIR = 'src/game/city/osm/tiles/';
const [bx, bz] = PLACES.Brunnsparken;
interface Wall { a: Pt; b: Pt; n: Pt; len: number; top: number }
const walls: Wall[] = [];
for (const name of readdirSync(DIR)) {
  const file = JSON.parse(readFileSync(DIR + name, 'utf8')) as TileFile;
  const [mx, mz] = file.middle;
  if (Math.hypot(mx - bx, mz - bz) > 420) continue;
  for (const bd of file.buildings) {
    const ring = unpack(bd as number[], 3, (bd.length - 3) / 2).map(([x, z]): Pt => [x + mx, z + mz]);
    let sum = 0;
    ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; sum += p[0] * q[1] - q[0] * p[1]; });
    if (sum > 0) ring.reverse();
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len > 0.05) walls.push({ a, b, len, n: [-(b[1] - a[1]) / len, (b[0] - a[0]) / len], top: (bd[0] as number) / 10 });
    });
  }
}
const found: Array<{ x: number; z: number; w: Wall; d: number; facing: number }> = [];
for (const [ex, ez] of [[0, 0], [-35, 0], [35, 0], [0, -30], [0, 30]]) for (let k = 0; k < 180; k++) {
  const o: Pt = [bx + ex, bz + ez], t = (k / 180) * Math.PI * 2, dx = Math.cos(t), dz = Math.sin(t);
  let best: (typeof found)[number] | null = null;
  for (const w of walls) {
    const fx = w.b[0] - w.a[0], fz = w.b[1] - w.a[1], den = dx * fz - dz * fx;
    if (Math.abs(den) < 1e-9) continue;
    const gx = w.a[0] - o[0], gz = w.a[1] - o[1];
    const d = (gx * fz - gz * fx) / den, u = (gx * dz - gz * dx) / den;
    if (d < 1 || u < 0 || u > 1 || (best && d > best.d)) continue;
    best = { x: o[0] + dx * d, z: o[1] + dz * d, w, d, facing: -(dx * w.n[0] + dz * w.n[1]) };
  }
  if (best && best.d < 170 && best.d > 8 && best.w.len > 8 && best.w.top > 9 && best.facing > 0.15) found.push(best);
}
console.error(`${walls.length} walls, ${found.length} in sight`);
const taken: typeof found = [];
// The near ones first, spread out, and pulled in from the wall's ends.
for (const f of found.sort((p, q) => p.d - q.d)) {
  const along = Math.min(f.w.len - 4, Math.max(4, Math.hypot(f.x - f.w.a[0], f.z - f.w.a[1])));
  f.x = f.w.a[0] + ((f.w.b[0] - f.w.a[0]) * along) / f.w.len;
  f.z = f.w.a[1] + ((f.w.b[1] - f.w.a[1]) * along) / f.w.len;
  if (taken.every((t) => Math.hypot(t.x - f.x, t.z - f.z) > 16)) taken.push(f);
}
for (const f of taken) console.log(`d=${f.d.toFixed(0)} from middle dx=${(f.x - bx).toFixed(0)} dz=${(f.z - bz).toFixed(0)} { x: ${f.x.toFixed(1)}, z: ${f.z.toFixed(1)}, nx: ${f.w.n[0].toFixed(3)}, nz: ${f.w.n[1].toFixed(3)}, top: ${f.w.top} } len=${f.w.len.toFixed(0)} facing=${f.facing.toFixed(2)}`);
