// The canals and the harbour as they are (`?jakt`): the water a good meter down between walls of granite, a kerb and a
// railing along the quays, and the bridges over it with decks and railings of their own. The rest of the city, by day
// and in the evening, has its water painted on the ground at the street's height (`streetOsm.ts`), which this takes the
// place of: `sunk` leaves the hole, and this fills it.

import { ShapeUtils, Vector2, Vector3 } from 'three';
import { hash01 } from '../clock';
import { scale, rgb, type RGB } from '../gfx/color';
import type { Physics, StaticCollider } from '../physics';
import type { Section } from '../world/section';
import { waterPaint } from '../world/streetOsm';
import { segmentDistance } from './trackIndex';
import { WATER_DOWN, type Pt } from './geo';

/** A railing: how high, how thick its bars, and how far between its posts. */
const RAIL = { high: 0.98, mid: 0.52, bar: 0.045, post: 0.06, every: 2.4 };
/** The kerb of granite at the edge, and the deck's own depth over the water. */
const KERB = { wide: 0.42, high: 0.14 };
const DECK = { y: -0.1, deep: 0.62, out: 1 };
const GRANITE = [0x6f6a66, 0x7b756f, 0x645f5c, 0x807a72].map(rgb), IRON = rgb(0x1d2422), STONE = rgb(0x8d877e), SETTS = rgb(0x5c5853);

/** A road or a track on its way over: its line, and half its width. */
export interface Way { line: Pt[]; half: number }

const inRing = (ring: Pt[], x: number, z: number): boolean => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
  }
  return hit;
};
/** Is there water at a place, among the areas (each its outer ring and then its islands)? */
export const wetIn = (areas: Pt[][][], x: number, z: number): boolean => areas.some((rings) => rings.reduce((n, r) => n + (inRing(r, x, z) ? 1 : 0), 0) % 2 === 1);

/** Where the ways cross the water: pieces of deck, each from `a` to `b`, `half` wide to either side. */
export function decks(areas: Pt[][][], ways: Way[], step = 0.5): Array<{ a: Pt; b: Pt; half: number; way: Way }> {
  const out: Array<{ a: Pt; b: Pt; half: number; way: Way }> = [];
  const boxes = areas.map((r) => [Math.min(...r[0].map((p) => p[0])), Math.max(...r[0].map((p) => p[0])), Math.min(...r[0].map((p) => p[1])), Math.max(...r[0].map((p) => p[1]))]);
  for (const way of ways) for (let i = 0; i + 1 < way.line.length; i++) {
    const a = way.line[i], b = way.line[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), h = way.half + DECK.out;
    if (len < 0.05 || !boxes.some(([x0, x1, z0, z1]) => Math.max(a[0], b[0]) > x0 - h && Math.min(a[0], b[0]) < x1 + h && Math.max(a[1], b[1]) > z0 - h && Math.min(a[1], b[1]) < z1 + h)) continue;
    const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, n = Math.max(1, Math.ceil(len / step));
    const at = (t: number): Pt => [a[0] + ux * t, a[1] + uz * t];
    // Any part of its own width over the water is enough; a street that only runs close by is none.
    const w = Math.max(0.2, way.half - 0.4), over = (t: number): boolean => { const [x, z] = at(t); return [-1, -0.5, 0, 0.5, 1].some((k) => wetIn(areas, x - uz * w * k, z + ux * w * k)); };
    let from: number | null = null;
    for (let k = 0; k <= n; k++) {
      const t = (k / n) * len, wet = over(t);
      if (wet && from === null) from = Math.max(0, t - step);
      if (from !== null && (!wet || k === n)) { if (t - from > 0.05) out.push({ a: at(from), b: at(t), half: h, way }); from = null; }
    }
  }
  return out;
}

/** The stretches along a line that `keep` says yes to, looked at every `step` meters. */
function stretches(a: Pt, b: Pt, step: number, keep: (x: number, z: number) => boolean): Array<[Pt, Pt]> {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(len / step)), out: Array<[Pt, Pt]> = [];
  const at = (k: number): Pt => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
  let from: number | null = null;
  for (let k = 0; k < n; k++) {
    const [x, z] = at(k + 0.5), yes = keep(x, z);
    if (yes && from === null) from = k;
    if (!yes && from !== null) { out.push([at(from), at(k)]); from = null; }
  }
  if (from !== null) out.push([at(from), at(n)]);
  return out;
}

/** Lays the water of a square into `s`: `areas` and `ways` in the square's own meters from its middle (`cx`, `cz`), `half` its half width. */
export function* layCanal(s: Section, physics: Physics, areas: Pt[][][], ways: Way[], cx: number, cz: number, y: number, half: number): Generator<void, StaticCollider[]> {
  const solid: StaticCollider[] = [], v = (p: Pt, h: number) => new Vector3(cx + p[0], y + h, cz + p[1]);
  if (!areas.length) return solid;
  const over = decks(areas, ways);
  yield;
  const decked = (x: number, z: number, but?: Way, slack = 0): boolean => over.some((d) => d.way !== but && segmentDistance(x, z, d.a, d.b) < d.half - slack);
  // What is laid is laid from both sides: which way it is wound does not matter then.
  const both = (a: Vector3, b: Vector3, c: Vector3, d: Vector3, paint: RGB) => { s.lit.quad(a, b, c, d, paint); s.lit.quad(d, c, b, a, paint); };
  const flat = (a: Pt, b: Pt, c: Pt, d: Pt, h: number, paint: RGB) => { const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) >= 0, q = [a, b, c, d].map((p) => v(p, h)); if (up) s.lit.quad(q[0], q[1], q[2], q[3], paint); else s.lit.quad(q[3], q[2], q[1], q[0], paint); };
  /** A bar along a line: its sides and its top. */
  const bar = (a: Pt, b: Pt, w: number, h0: number, h1: number, paint: RGB) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (-(b[1] - a[1]) / len) * (w / 2), nz = ((b[0] - a[0]) / len) * (w / 2);
    const l: Pt[] = [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz]], r: Pt[] = [[a[0] - nx, a[1] - nz], [b[0] - nx, b[1] - nz]];
    both(v(l[0], h0), v(l[1], h0), v(l[1], h1), v(l[0], h1), paint);
    both(v(r[0], h0), v(r[1], h0), v(r[1], h1), v(r[0], h1), paint);
    flat(l[0], l[1], r[1], r[0], h1, paint);
  };
  const railing = (a: Pt, b: Pt, foot: number) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.3) return;
    for (const h of [RAIL.mid, RAIL.high]) bar(a, b, RAIL.bar, h - RAIL.bar, h, IRON);
    const n = Math.max(1, Math.round(len / RAIL.every)), ux = ((b[0] - a[0]) / len) * RAIL.post * 0.5, uz = ((b[1] - a[1]) / len) * RAIL.post * 0.5;
    for (let k = 0; k <= n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n; bar([x - ux, z - uz], [x + ux, z + uz], RAIL.post, foot, RAIL.high + 0.03, IRON); }
    // Nobody walks through it.
    solid.push(physics.turnedBox({ x: cx + (a[0] + b[0]) / 2, y: y + 0.05, z: cz + (a[1] + b[1]) / 2 }, { x: len / 2 + 0.12, y: 1.05, z: 0.13 }, Math.atan2(-(b[1] - a[1]), b[0] - a[0])));
  };
  // The water itself.
  for (const [outer, ...holes] of areas) {
    const rings = [outer, ...holes].map((r) => r.map(([x, z]) => new Vector2(x, z))), all = rings.flat(), paint = (p: Vector3) => waterPaint(p);
    for (const [i, j, k] of ShapeUtils.triangulateShape(rings[0], rings.slice(1))) {
      const [a, b, c] = [i, j, k].map((n) => v([all[n].x, all[n].y], -WATER_DOWN));
      if ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) >= 0) s.lit.tri(a, b, c, paint); else s.lit.tri(a, c, b, paint);
    }
  }
  yield;
  // The walls, block by block, and what stands on them where no bridge goes out.
  let k = 0;
  for (const rings of areas) for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      // The square's own edge, where the water goes on into the next.
      if (len < 0.05 || [0, 1].some((c) => Math.abs(a[c]) > half - 0.05 && Math.abs(b[c]) > half - 0.05 && Math.sign(a[c]) === Math.sign(b[c]))) continue;
      const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const land = wetIn(areas, mid[0] - uz * 0.05, mid[1] + ux * 0.05) ? -1 : 1, nx = -uz * land, nz = ux * land;
      const n = Math.max(1, Math.round(len / 1.5));
      for (let row = 0; row < 3; row++) for (let c = 0; c < n; c++) {
        const t0 = (c / n) * len, t1 = ((c + 1) / n) * len, h1 = -0.02 - row * 0.47, h0 = h1 - 0.45, chance = hash01(++k, 877);
        const p: Pt = [a[0] + ux * t0, a[1] + uz * t0], q: Pt = [a[0] + ux * t1, a[1] + uz * t1];
        // The lowest course is dark and green from the water.
        both(v(p, h0 - 0.02), v(q, h0 - 0.02), v(q, h1), v(p, h1), row === 2 ? scale(rgb(0x3c4236), 0.8 + chance * 0.4) : scale(GRANITE[Math.floor(chance * GRANITE.length)], row ? 0.72 : 0.95));
      }
      for (const [p, q] of stretches(a, b, 0.5, (x, z) => !decked(x + nx * 0.2, z + nz * 0.2))) {
        const kp: Pt = [p[0] + nx * KERB.wide * 0.4, p[1] + nz * KERB.wide * 0.4], kq: Pt = [q[0] + nx * KERB.wide * 0.4, q[1] + nz * KERB.wide * 0.4];
        bar(kp, kq, KERB.wide, -0.3, KERB.high, STONE);
        railing(kp, kq, KERB.high);
      }
      if (i % 24 === 23) yield;
    }
  }
  yield;
  // The bridges: a deck under whatever goes over, its edge toward the water, and a railing where it is the outermost.
  for (const d of over) {
    const len = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]), ux = (d.b[0] - d.a[0]) / len, uz = (d.b[1] - d.a[1]) / len;
    const at = (p: Pt, off: number): Pt => [p[0] - uz * off, p[1] + ux * off];
    flat(at(d.a, d.half), at(d.b, d.half), at(d.b, -d.half), at(d.a, -d.half), DECK.y, SETTS);
    for (const side of [1, -1]) {
      const out = d.half * side;
      for (const [p, q] of stretches(at(d.a, out), at(d.b, out), 0.5, (x, z) => wetIn(areas, x, z) && !decked(x, z, d.way, 0.05))) {
        both(v(p, -DECK.deep), v(q, -DECK.deep), v(q, DECK.y), v(p, DECK.y), scale(STONE, 0.6));
        const ip: Pt = [p[0] + uz * 0.12 * side, p[1] - ux * 0.12 * side], iq: Pt = [q[0] + uz * 0.12 * side, q[1] - ux * 0.12 * side];
        bar(ip, iq, 0.24, DECK.y, KERB.high, STONE);
        railing(ip, iq, KERB.high);
      }
    }
  }
  return solid;
}
