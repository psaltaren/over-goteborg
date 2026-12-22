// Where one can walk and drive in the hunt (`?jakt`): `bun scripts/gbg-walk.ts` with `bun run dev` running. It opens the
// game, builds the city square by square, and asks the physics for every square meter whether a person has room there;
// what can be reached on foot from where the hunt starts is kept. The roads for cars come from the squares' own files,
// joined into one net. Out comes `src/game/city/hunt/walk.json`, read by `hunt/nav.ts`. Run it again when houses,
// quays or furniture in the inner city change.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { unpack, type TileFile } from '../src/game/city/tiles';
import { TrackIndex, segmentDistance } from '../src/game/city/trackIndex';
import { readLinks, type TrackFile } from '../src/game/city/trackData';
import type { Pt } from '../src/game/city/geo';

const BOX = { x0: -140, z0: -800, w: 1140, h: 700 };
const START: Pt = [66, -306];
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const CITY = join(import.meta.dir, '..', 'src', 'game', 'city');

/** One browser takes a band of the city: every cell's room, as rows of 0 and 1. */
async function band(x0: number, x1: number): Promise<Uint8Array> {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 320, height: 200 });
    await page.goto('http://localhost:5180/?debug&clock=2026-12-22T03:40&weather=clear', { waitUntil: 'load' });
    await new Promise((r) => setTimeout(r, 1200));
    await page.click('#start');
    await page.waitForFunction('window.__us', { timeout: 40_000 });
    const out = new Uint8Array((x1 - x0) * BOX.h);
    for (let x = x0; x < x1; x += 200) for (let z = 0; z < BOX.h; z += 200) {
      const w = Math.min(200, x1 - x), h = Math.min(200, BOX.h - z);
      const cx = BOX.x0 + x + w / 2, cz = BOX.z0 + z + h / 2;
      const bits = (await page.evaluate(`(async () => {
        const { player, world, physics } = __us;
        player.enabled = false;
        player.teleport(player.feet.clone().set(${cx}, 60, ${cz}));
        await world.settle(${cx}, ${cz}, 40000, 260);
        physics.step(1 / 60);
        const p = player.collider; let s = '';
        // A step up onto a platform is still ground.
        for (let i = 0; i < ${w}; i++) for (let j = 0; j < ${h}; j++) {
          const X = ${BOX.x0 + x} + i + 0.5, Z = ${BOX.z0 + z} + j + 0.5;
          s += physics.free(X, 18, Z, p) || physics.free(X, 18.27, Z, p) ? '1' : '0';
        }
        return s;
      })()`)) as string;
      for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) out[(x - x0 + i) * BOX.h + z + j] = bits.charCodeAt(i * h + j) - 48;
    }
    return out;
  } finally {
    await browser.close();
  }
}

const cut = [0, 400, 800, BOX.w];
const bands = await Promise.all(cut.slice(1).map((x1, i) => band(cut[i], x1)));
const free = new Uint8Array(BOX.w * BOX.h);
bands.forEach((b, i) => free.set(b, cut[i] * BOX.h));

// The physics knows walls, not what lies within them: the houses' insides and the water (but for its bridges) are
// taken out by the map.
const even = (rings: Pt[][], x: number, z: number) => {
  let inside = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
};
const fill = (rings: Pt[][], but?: (x: number, z: number) => boolean) => {
  const all = rings.flat();
  if (all.length < 3) return;
  const [i0, i1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))].map((x) => Math.floor(x - BOX.x0));
  const [j0, j1] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))].map((z) => Math.floor(z - BOX.z0));
  for (let i = Math.max(0, i0); i <= Math.min(BOX.w - 1, i1); i++) for (let j = Math.max(0, j0); j <= Math.min(BOX.h - 1, j1); j++) {
    const x = BOX.x0 + i + 0.5, z = BOX.z0 + j + 0.5;
    if (even(rings, x, z) && !but?.(x, z)) free[i * BOX.h + j] = 0;
  }
};
for (const f of readdirSync(join(CITY, 'osm', 'tiles'))) {
  const t = JSON.parse(readFileSync(join(CITY, 'osm', 'tiles', f), 'utf8')) as TileFile;
  const [i, j] = f.replace('.json', '').split('_').map(Number);
  const put = (line: Pt[]): Pt[] => line.map(([x, z]) => [x + (i + 0.5) * 250, z + (j + 0.5) * 250]);
  for (const b of t.buildings) if (!b[1]) fill([put(unpack(b as number[], 3, (b.length - 3) / 2))]);
  // A part that starts high up has a passage under it.
  for (const h of t.houses ?? []) for (const part of h.parts) if (part.m < 25) fill([put(unpack(part.r, 0, part.r.length / 2))]);
  const ways = t.roads.map((r) => ({ line: put(unpack(r, 3, (r.length - 3) / 2)), h: r[1] / 20 + 0.8 }));
  const bridge = (x: number, z: number) => ways.some(({ line, h }) => line.some((a, k) => k > 0 && segmentDistance(x, z, line[k - 1], a) < h));
  for (const area of t.areas) {
    if (area[0] !== 2) continue;
    const rings: Pt[][] = [];
    for (let at = 1; at < area.length; at += 1 + 2 * area[at]) rings.push(put(unpack(area, at + 1, area[at])));
    fill(rings, bridge);
  }
}

// What can be walked to from the start.
const reach = new Uint8Array(free.length);
const cell = (x: number, z: number) => Math.floor(x - BOX.x0) * BOX.h + Math.floor(z - BOX.z0);
const queue = [cell(...START)];
if (!free[queue[0]]) throw new Error('No room at the start');
reach[queue[0]] = 1;
while (queue.length) {
  const c = queue.pop()!, j = c % BOX.h;
  for (const [n, ok] of [[c - 1, j > 0], [c + 1, j < BOX.h - 1], [c - BOX.h, true], [c + BOX.h, true]] as Array<[number, boolean]>) {
    if (ok && n >= 0 && n < free.length && free[n] && !reach[n]) { reach[n] = 1; queue.push(n); }
  }
}

const tracks = new TrackIndex(readLinks(JSON.parse(readFileSync(join(CITY, 'osm', 'tracks.json'), 'utf8')) as TrackFile));
// The roads, joined where their points meet. A street the trams have for themselves is no road for cars.
type Edge = { a: string; b: string; w: number };
const nodes = new Map<string, Pt>(), edges = new Map<string, Edge>();
const roads: Array<{ line: Pt[]; w: number }> = [];
for (const f of readdirSync(join(CITY, 'osm', 'tiles'))) {
  const t = JSON.parse(readFileSync(join(CITY, 'osm', 'tiles', f), 'utf8')) as TileFile;
  const [i, j] = f.replace('.json', '').split('_').map(Number);
  const cx = (i + 0.5) * 250, cz = (j + 0.5) * 250;
  for (const r of t.roads) if (r[0] === 0) roads.push({ line: unpack(r, 3, (r.length - 3) / 2).map(([x, z]) => [x + cx, z + cz]), w: r[1] / 10 });
}
const id = ([x, z]: Pt) => {
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const k = `${Math.round(x / 0.6) + i}_${Math.round(z / 0.6) + j}`, p = nodes.get(k);
    if (p && Math.hypot(p[0] - x, p[1] - z) < 0.6) return k;
  }
  const k = `${Math.round(x / 0.6)}_${Math.round(z / 0.6)}`;
  nodes.set(k, [x, z]);
  return k;
};
const inBox = ([x, z]: Pt) => x > BOX.x0 && x < BOX.x0 + BOX.w && z > BOX.z0 && z < BOX.z0 + BOX.h;
const open = (x: number, z: number) => inBox([x, z]) && reach[cell(x, z)] === 1;
for (const { line, w } of roads) {
  let on = 0, blocked = 0, n = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0; s < len; s += 2) {
      const x = a[0] + ((b[0] - a[0]) * s) / len, z = a[1] + ((b[1] - a[1]) * s) / len;
      n++;
      if (tracks.distance(x, z) < 2.2) on++;
      if (!open(x, z)) blocked++;
    }
  }
  if (!n || on / n > 0.25 || blocked / n > 0.12 || w < 3) continue;
  for (let i = 0; i + 1 < line.length; i++) {
    const a = id(line[i]), b = id(line[i + 1]);
    if (a !== b) edges.set(a < b ? `${a}|${b}` : `${b}|${a}`, { a, b, w });
  }
}
// Short dead ends go, over and over, then every island but the largest.
const at = new Map<string, Set<string>>();
const link = (k: string, e: Edge) => { for (const n of [e.a, e.b]) { if (!at.has(n)) at.set(n, new Set()); at.get(n)!.add(k); } };
for (const [k, e] of edges) link(k, e);
const drop = (k: string) => { const e = edges.get(k)!; edges.delete(k); for (const n of [e.a, e.b]) { at.get(n)!.delete(k); if (!at.get(n)!.size) at.delete(n); } };
for (;;) {
  let gone = 0;
  for (const [n, es] of [...at]) {
    if (es.size !== 1 || !at.has(n)) continue;
    const chain: string[] = [];
    let here = n, k = [...es][0], len = 0;
    for (;;) {
      const e = edges.get(k)!, next = e.a === here ? e.b : e.a;
      len += Math.hypot(nodes.get(next)![0] - nodes.get(here)![0], nodes.get(next)![1] - nodes.get(here)![1]);
      chain.push(k);
      const on = at.get(next)!;
      if (on.size !== 2) break;
      here = next;
      k = [...on].find((o) => o !== k)!;
    }
    if (len < 45) { chain.forEach(drop); gone++; }
  }
  if (!gone) break;
}
const island = new Map<string, number>();
const sizes: number[] = [];
for (const n of at.keys()) {
  if (island.has(n)) continue;
  const q = [n]; let size = 0;
  island.set(n, sizes.length);
  while (q.length) {
    const m = q.pop()!;
    for (const k of at.get(m)!) {
      const e = edges.get(k)!, o = e.a === m ? e.b : e.a;
      size += Math.hypot(nodes.get(e.a)![0] - nodes.get(e.b)![0], nodes.get(e.a)![1] - nodes.get(e.b)![1]) / 2;
      if (!island.has(o)) { island.set(o, sizes.length); q.push(o); }
    }
  }
  sizes.push(size);
}
const index = new Map<string, number>();
const points: number[] = [], drive: number[] = [];
const num = (n: string) => {
  if (!index.has(n)) { index.set(n, index.size); const p = nodes.get(n)!; points.push(Math.round(p[0] * 10), Math.round(p[1] * 10)); }
  return index.get(n)!;
};
for (const e of edges.values()) if (sizes[island.get(e.a)!] > 150) drive.push(num(e.a), num(e.b), Math.round(e.w * 10));

// 0 no room, 1 room, 2 on the tracks, 3 on a road.
const kinds = new Uint8Array(free.length);
const kept = [...edges.values()].map((e) => ({ a: nodes.get(e.a)!, b: nodes.get(e.b)!, h: e.w / 2 }));
for (let i = 0; i < BOX.w; i++) for (let j = 0; j < BOX.h; j++) {
  const c = i * BOX.h + j;
  if (!reach[c]) continue;
  const x = BOX.x0 + i + 0.5, z = BOX.z0 + j + 0.5;
  kinds[c] = tracks.distance(x, z) < 2.1 ? 2 : 1;
}
for (const { a, b, h } of kept) for (let i = Math.floor(Math.min(a[0], b[0]) - h - BOX.x0); i <= Math.max(a[0], b[0]) + h - BOX.x0; i++) for (let j = Math.floor(Math.min(a[1], b[1]) - h - BOX.z0); j <= Math.max(a[1], b[1]) + h - BOX.z0; j++) {
  if (i < 0 || j < 0 || i >= BOX.w || j >= BOX.h) continue;
  const c = i * BOX.h + j;
  if (kinds[c] === 1 && segmentDistance(BOX.x0 + i + 0.5, BOX.z0 + j + 0.5, a, b) < h) kinds[c] = 3;
}
// Runs along z, column by column: how many of the same, and which, two characters to a run (a run is at most 1023).
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
let runs = '';
for (let c = 0; c < kinds.length;) {
  let n = 1;
  while (n < 1023 && c + n < kinds.length && kinds[c + n] === kinds[c]) n++;
  const v = n * 4 + kinds[c];
  runs += ABC[v >> 6] + ABC[v & 63];
  c += n;
}
const file = JSON.stringify({ x0: BOX.x0, z0: BOX.z0, w: BOX.w, h: BOX.h, runs, points, drive });
writeFileSync(join(CITY, 'hunt', 'walk.json'), file);
console.log({ free: free.reduce((a, b) => a + b, 0), reached: reach.reduce((a, b) => a + b, 0), roads: roads.length, edges: drive.length / 3, islands: sizes.filter((s) => s > 150).map(Math.round), km: sizes.reduce((a, b) => a + b, 0) / 1000, bytes: file.length, gzip: Bun.gzipSync(file).length });
