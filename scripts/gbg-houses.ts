/**
 * The houses from Centralstationen to Domkyrkan as they stand: OpenStreetMap's outlines and building parts (© its
 * contributors, ODbL) with the roofs' measured heights from Göteborgs Stad's base map (CC0, `gbg-baskarta.ts`), written
 * into the squares' files (`src/game/city/osm/tiles/`) as `houses` in the place of the plain `buildings` there, and the
 * city's own lamp posts as `lamps`. Run it after `gbg-osm.ts`, which writes the squares anew without them.
 *
 *   bun scripts/gbg-houses.ts             (asks Overpass, and reads the base map from the city)
 *   bun scripts/gbg-houses.ts --cached    (from the last answers)
 */
import { existsSync, readFileSync } from 'node:fs';
import { bbox, cityTiles, grow, toGame, type Pt, type Rect } from '../src/game/city/geo';
import { type House, type HousePart, packRing, ROOF, type RoofForm } from '../src/game/city/real/data';
import { LETTERING, LOOKS } from '../src/game/city/real/looks';
import { unpack, type TileFile } from '../src/game/city/tiles';
import { BASKARTA, baskarta } from './gbg-baskarta';
import { colourOf, heightOf, LICENSE, overpass, packed, simplify, writeJson, type El } from './osm-lib';

/** The way there, and how far from it the houses are taken from the base map. */
const WAY: Pt[] = ([[57.7090, 11.9735], [57.7077, 11.9732], [57.70708, 11.96845], [57.7066, 11.9655], [57.7061, 11.9628], [57.70427, 11.96363]] as const).map(([a, b]) => toGame(a, b));
const REACH = 95;
/** The parts of the way that are done: the houses within so far of each place. The rest keep their plain looks. */
const DONE: Array<{ at: Pt; reach: number }> = [
  { at: toGame(57.70773, 11.97319), reach: 135 }, // Drottningtorget
  { at: toGame(57.70708, 11.96845), reach: 130 }, // Brunnsparken
  { at: toGame(57.7065, 11.9652), reach: 130 }, // Gustaf Adolfs torg and Stora Hamnkanalen
  { at: toGame(57.7055, 11.9632), reach: 90 }, // the corner of Södra and Västra Hamngatan
  { at: toGame(57.70427, 11.96363), reach: 100 }, // Domkyrkan
];
/** Built by hand (`real/square.ts`): the round kiosk. Its plain building goes, and no house comes in its place. */
const BY_HAND = [1013465720];
/** Houses that stand in steps, or lower behind: cut across the way given (a direction, and how far along it from the middle of the world each cut lies), with the eaves of each piece in that order, and the top of its roof where it has one. */
interface Cut { along: Pt; at: number[]; eaves: Array<number | [number, number]>; /** How its highest piece is cut again. */ then?: Cut }
const CUT: Record<number, Cut> = {
  // Grand Central, opened on 12 December 2026 and not in the city's survey yet: its five steps down to the west, their
  // heights after photographs from the north and the east, measured against its eight-meter hall.
  23096726: { along: [1, 0], at: [41.6, 80.7, 98.6, 116.5], eaves: [20.5, 18.3, 17, 16, 15] },
  73851090: { along: [0, 1], at: [-466], eaves: [[13.7, 23], [15.5, 25]] }, // Radisson Blu Scandinavia, lower to Stora Nygatan
  1229859: { along: [0, 1], at: [-437], eaves: [17.9, 26.3] }, // the brick block on Hotellplatsen, the same way
  9552812: { along: [1, 0], at: [822], eaves: [[19.6, 22.6], [12.4, 16.4]] }, // Sveahuset, lower down Magasinsgatan
  83739524: { along: [0, 1], at: [-461], eaves: [[12.8, 16], [16.1, 19.6]] }, // the bank palace on Södra Hamngatan and its wing on Drottninggatan
  1270702: { along: [1, 0], at: [812], eaves: [[17.9, 21.2], [11.5, 17.5]], then: { along: [0, 1], at: [-625], eaves: [[11.9, 16.6], [17.9, 21.2]] } },
};
/** Eaves and tops the map does not give, or gives of another part: measured along the streets, the roofs after photographs. */
const HEIGHT: Record<number, [number, number]> = {
  85144091: [11.6, 14.5], 149980419: [17.4, 22.6], 2416394: [15.8, 19.5], 1136809: [13.3, 18], 2122303: [11.2, 17.3], 83739521: [15.8, 18], 83739565: [22.7, 28], 1590072411: [16.4, 20], 1590072407: [16.9, 20.6],
  85144769: [20.4, 23.6], 158418814: [17.2, 19], 2124185: [17.2, 19.6], 158623438: [16.2, 19], 2122267: [13.2, 15.7], 1561672016: [17.8, 17.8],
  2122268: [13.2, 16], 2122270: [13.5, 16], 5623934: [12.5, 16], 232120028: [19, 19.2], 1356517608: [31.5, 31.5], 232420031: [18.2, 21.8], 1561672004: [14.8, 14.8], 1561672009: [17, 17],
};
/** Low houses in yards behind the way, and far ones: they keep their plain looks. */
const PLAIN = [183618951, 158623436, 158449670, 85144078, 85144089, 73849929, 158420116, 1388221272, 183924439, 183924440, 183628591, 158449662];
/** Parts drawn by hand instead (`real/sights.ts`): the lantern on Domkyrkan's tower. */
const LANTERN = [232120025, 232120026];
/** Tyska kyrkan's tower as surveyed, flush with the church's west front: the map has it 3 m too far in and too narrow. */
const TOWER: Record<number, Pt[]> = { 1356517608: [[633.9, -335.6], [622, -335.6], [622, -324.1], [633.9, -324.1]] };
const DIR = 'src/game/city/osm/tiles';

const area = (r: Pt[]) => r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0) / 2;
const middle = (r: Pt[]): Pt => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
const toLine = (p: Pt, a: Pt, b: Pt) => {
  const [ex, ez] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(p[0] - a[0] - t * ex, p[1] - a[1] - t * ez);
};
const inside = (p: Pt, r: Pt[]) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
};
const done = (r: Pt[]) => DONE.some((d) => inside(d.at, r) || r.some((p, i) => toLine(d.at, p, r[(i + 1) % r.length]) < d.reach));
const toWay = (r: Pt[]) => Math.min(...r.map((p) => Math.min(...WAY.slice(1).map((b, i) => toLine(p, WAY[i], b)))), ...WAY.map((w) => (inside(w, r) ? 0 : Infinity)));

const xs = WAY.map((p) => p[0]), zs = WAY.map((p) => p[1]);
const around: Rect = grow({ x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }, REACH + 60);
const near = bbox(around).join(',');
const els = await overpass(`(way[building](${near});relation[building](${near});way["building:part"](${near});relation["building:part"](${near}););out geom;`, 'gbg-houses');
const city = await baskarta(57.7065, 11.9685, 620);

/** An element's outer rings, joined where they come in pieces, turning so walls face out (as `streetOsm.ts` has them). */
function outline(e: El): Pt[][] {
  const g = (list?: Array<{ lat: number; lon: number }>) => (list ?? []).map((p) => toGame(p.lat, p.lon));
  const same = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.05;
  const chains = e.type === 'way' ? [g(e.geometry)] : (e.members ?? []).filter((m) => m.role !== 'inner' && m.geometry).map((m) => g(m.geometry));
  const rings: Pt[][] = [];
  while (chains.length) {
    const c = chains.pop()!;
    while (!same(c[0], c[c.length - 1])) {
      const end = c[c.length - 1];
      const k = chains.findIndex((o) => same(o[0], end) || same(o[o.length - 1], end));
      if (k < 0) break;
      const [o] = chains.splice(k, 1);
      c.push(...(same(o[0], end) ? o : o.reverse()).slice(1));
    }
    if (c.length > 3 && same(c[0], c[c.length - 1])) rings.push(c.slice(0, -1));
  }
  return rings.map((r) => (area(r) > 0 ? r.reverse() : r));
}

/** How far to move a house so its walls lie on the base map's roof edges, which are surveyed: at most a couple of meters. */
function settle(r: Pt[]): Pt {
  let [dx, dz] = [0, 0];
  for (const tol of [2.5, 1.5, 0.8]) {
    let [a, b, c, u, v] = [1e-3, 0, 1e-3, 0, 0];
    r.forEach((p, i) => {
      const q = r[(i + 1) % r.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 4) return;
      const [nx, nz] = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len];
      for (const e of city.edges) {
        const el = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
        if (el < 2 || e.canopy || Math.abs(((e.b[0] - e.a[0]) * nx + (e.b[1] - e.a[1]) * nz) / el) > 0.06) continue;
        const m: Pt = [(e.a[0] + e.b[0]) / 2 - p[0] - dx, (e.a[1] + e.b[1]) / 2 - p[1] - dz];
        const along = (m[0] * (q[0] - p[0]) + m[1] * (q[1] - p[1])) / len, off = m[0] * nx + m[1] * nz;
        if (along < 0 || along > len || Math.abs(off) > tol) continue;
        a += el * nx * nx; b += el * nx * nz; c += el * nz * nz; u += el * off * nx; v += el * off * nz;
      }
    });
    const det = a * c - b * b;
    if (det < 1) break;
    dx += (u * c - v * b) / det;
    dz += (a * v - b * u) / det;
  }
  return Math.hypot(dx, dz) < 2.6 ? [dx, dz] : [0, 0];
}

/** Each side of a ring laid on the surveyed roof edge along it, where there is one within three meters. */
function snapped(r: Pt[]): Pt[] {
  const n = r.length;
  const sides = r.map((p, i) => {
    const q = r[(i + 1) % n], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const d: Pt = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], o: Pt = [-d[1], d[0]];
    const found: Array<[number, number]> = [];
    if (len >= 4) for (const e of city.edges) {
      const el = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
      if (el < 2 || e.canopy || Math.abs(((e.b[0] - e.a[0]) * o[0] + (e.b[1] - e.a[1]) * o[1]) / el) > 0.08) continue;
      // Its distance right by the side's middle: a long edge along a whole row may lean a little from it.
      const [sa, sb] = [e.a, e.b].map((c) => (c[0] - p[0]) * d[0] + (c[1] - p[1]) * d[1]), [oa, ob] = [e.a, e.b].map((c) => (c[0] - p[0]) * o[0] + (c[1] - p[1]) * o[1]);
      const off = oa + ((ob - oa) * (Math.max(Math.min(sa, sb), Math.min(Math.max(sa, sb), len / 2)) - sa)) / (sb - sa);
      const [s, t] = [e.a, e.b].map((c) => (c[0] - p[0]) * d[0] + (c[1] - p[1]) * d[1]).sort((u, v) => u - v);
      const beside = Math.min(len, t) - Math.max(0, s);
      if (beside > 0 && Math.abs(off) < 3.2) found.push([off, beside]);
    }
    // The nearest line that covers at least a third of the side.
    let shift = 0, least = Infinity;
    for (const [off] of found) {
      const same = found.filter((f) => Math.abs(f[0] - off) < 0.25), covers = same.reduce((s, f) => s + f[1], 0);
      if (covers > len / 3 && Math.abs(off) < least) [shift, least] = [same.reduce((s, f) => s + f[0] * f[1], 0) / covers, Math.abs(off)];
    }
    return { p: [p[0] + o[0] * shift, p[1] + o[1] * shift] as Pt, d, o, shift };
  });
  return r.map((p, i) => {
    const [a, b] = [sides[(i + n - 1) % n], sides[i]];
    const cross = a.d[0] * b.d[1] - a.d[1] * b.d[0];
    // A corner hardly there goes with the side that was laid on a line.
    if (Math.abs(cross) < 0.3) { const by = !a.shift ? b : !b.shift ? a : null; return by ? [p[0] + by.o[0] * by.shift, p[1] + by.o[1] * by.shift] as Pt : [p[0] + (a.o[0] * a.shift + b.o[0] * b.shift) / 2, p[1] + (a.o[1] * a.shift + b.o[1] * b.shift) / 2] as Pt; }
    const t = ((b.p[0] - a.p[0]) * b.d[1] - (b.p[1] - a.p[1]) * b.d[0]) / cross;
    return [a.p[0] + a.d[0] * t, a.p[1] + a.d[1] * t] as Pt;
  });
}

/** How high a surveyed edge lies over the street right under it: the city slopes, and a yard is not a street. */
const heights = new Map<(typeof city.edges)[number], number>();
const over = (e: (typeof city.edges)[number]) => {
  let h = heights.get(e);
  if (h === undefined) heights.set(e, h = e.h - city.ground([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]));
  return h;
};

/**
 * The measured height of the roof's edge over the ground, along a ring: the median by length, or null where there is
 * none. With `about`, only of the edges near that height, so a higher or lower neighbour's are left out.
 */
function eavesOf(r: Pt[], about: number | null = null, within = 4.5, sides: Array<[Pt, Pt]> = r.map((p, i) => [p, r[(i + 1) % r.length]])): number | null {
  // Where a wall has two edges, a veranda's under the house's own, the nearest to that height counts.
  if (about !== null && within > 1.5) {
    const close = eavesOf(r, about, within / 2, sides);
    if (close !== null) return close;
  }
  const found: Array<[number, number]> = [];
  for (const e of city.heights) {
    const m: Pt = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];
    if (e.canopy || (about !== null && Math.abs(over(e) - about) > within) || !sides.some(([p, q]) => toLine(m, p, q) < 0.9)) continue;
    found.push([over(e), Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1])]);
  }
  const all = found.reduce((s, f) => s + f[1], 0);
  if (all < 6) return null;
  found.sort((p, q) => p[0] - q[0]);
  let sum = 0;
  for (const [h, len] of found) if ((sum += len) >= all / 2) return h;
  return null;
}

/** The streets one can walk along, for telling a house's front from its yard. */
const streets: Array<{ a: Pt; b: Pt; half: number }> = [];
for (const { key } of cityTiles()) {
  if (!existsSync(`${DIR}/${key}.json`)) continue;
  const f = JSON.parse(readFileSync(`${DIR}/${key}.json`, 'utf8')) as TileFile;
  for (const r of f.roads) {
    const line = unpack(r, 3, (r.length - 3) / 2).map(([x, z]) => [x + f.middle[0], z + f.middle[1]] as Pt);
    line.slice(1).forEach((b, i) => streets.push({ a: line[i], b, half: r[1] / 20 }));
  }
}
/** The sides of a ring that a street runs along: the others stand to yards, or against a neighbour. */
const fronts = (r: Pt[]): Array<[Pt, Pt]> => r.map((p, i) => [p, r[(i + 1) % r.length]] as [Pt, Pt]).filter(([p, q]) => {
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (len < 3) return false;
  const [nx, nz] = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len], m: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  return streets.some(({ a, b, half }) => {
    const el = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (el < 1 || Math.abs(((b[0] - a[0]) * nx + (b[1] - a[1]) * nz) / el) > 0.35) return false;
    const off = ((a[0] + b[0]) / 2 - m[0]) * nx + ((a[1] + b[1]) / 2 - m[1]) * nz;
    return off > 0 && off - half < 14 && toLine([m[0] + nx * off, m[1] + nz * off], a, b) < 4;
  });
});

const FORMS: Record<string, RoofForm> = { flat: ROOF.flat, gabled: ROOF.gabled, hipped: ROOF.hipped, 'half-hipped': ROOF.hipped, pyramidal: ROOF.hipped, mansard: ROOF.mansard, gambrel: ROOF.mansard, round: ROOF.gabled, skillion: ROOF.flat, many: ROOF.mansard };
const shapeOf = (rise: number) => (rise < 0.5 ? 'flat' : rise > 5 ? 'mansard' : 'hipped');
const num = (v?: string) => { const n = parseFloat((v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };

/** Houses OSM has as one block that stand as a high one with low wings: what counts as high, the wings' height and the roof's. */
const STEPPED: Record<number, { over: number; low: number; rise: number }> = {
  1229863: { over: 12, low: 4.6, rise: 3.6 }, // Hotel Eggers and its verandas
};
/** Houses and parts that have the measured height of their front all over: lower behind, or with storeys set back from it. */
const FRONT: Record<number, number> = { 1561672002: 20.1, 1589941717: 12.9, 1589941723: 18.6, 1589941714: 17.4, 1590073764: 13, 1589941715: 13.9, 1589941721: 13.8 };
const swell = (r: Pt[]): Pt[] => { const m = middle(r); return r.map(([x, z]) => [m[0] + (x - m[0]) * 1.03, m[1] + (z - m[1]) * 1.03]); };
/** The part of a ring outside the line from `a` to `b` (its left, as the walls face). */
function beyond(r: Pt[], a: Pt, b: Pt): Pt[] {
  const out = (p: Pt) => -(b[1] - a[1]) * (p[0] - a[0]) + (b[0] - a[0]) * (p[1] - a[1]);
  return r.flatMap((p, i) => {
    const q = r[(i + 1) % r.length], [s, t] = [out(p), out(q)];
    const cross: Pt[] = s > 0 !== t > 0 ? [[p[0] + ((q[0] - p[0]) * s) / (s - t), p[1] + ((q[1] - p[1]) * s) / (s - t)]] : [];
    return s > 0 ? [p, ...cross] : cross;
  });
}
/** The points' convex hull, turning as the outlines do. */
function hull(p: Pt[]): Pt[] {
  const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Pt[]) => {
    const h: Pt[] = [];
    for (const q of list) {
      while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (q[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (q[0] - h[h.length - 2][0]) <= 0) h.pop();
      h.push(q);
    }
    return h.slice(0, -1);
  };
  const r = simplify([...half(s), ...half([...s].reverse())], 0.6);
  return area(r) > 0 ? r.reverse() : r;
}

const parts = els.filter((e) => e.tags?.['building:part'] && e.tags['building:part'] !== 'no' && !e.tags.building);
const houses: Array<{ house: House; mid: Pt; rings: Pt[][] }> = [];
const gone: Pt[][] = [];
const report: string[] = [];
for (const e of els) {
  const t = e.tags;
  if (!t?.building || t.building === 'roof' || t.building === 'no' || t.building === 'greenhouse' || t.location === 'underground' || t.layer?.startsWith('-')) continue;
  for (const raw of outline(e)) {
    // The stops' glass shelters are laid with the platforms.
    if (t.shelter_type === 'public_transport' && done(raw)) gone.push(raw);
    // The flight of steps before Sahlgrenska huset, built as steps (`real/sights.ts`).
    if (e.id === 222895325) { gone.push(raw); continue; }
    if (PLAIN.includes(e.id)) continue;
    const size = Math.abs(area(raw));
    if ((size < 40 && !LOOKS[e.id]) || (!CUT[e.id] && (toWay(raw) > REACH || !done(raw)))) continue;
    const [dx, dz] = settle(raw);
    const moved = snapped(simplify(raw.map(([x, z]) => [x + dx, z + dz] as Pt), 0.25));
    const mid = middle(moved);
    const measured = eavesOf(moved, null, 4.5, fronts(moved)) ?? eavesOf(moved);
    const mine = parts.filter((p) => !LANTERN.includes(p.id)).flatMap((p) => outline(p).filter((r) => inside(within(r), raw)).map((r) => ({ p, r })));
    // The parts have to make up the house, or the outline stays under them.
    const whole = mine.filter(({ p }) => !num(p.tags!.min_height)).reduce((s, { r }) => s + Math.abs(area(r)), 0) > 0.6 * size;
    const list = [...(whole ? [] : [{ p: e, r: raw }]), ...mine];
    const step = STEPPED[e.id];
    if (step) {
      const high = hull(city.edges.filter((d) => !d.canopy && over(d) > step.over && inside([(d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2], swell(moved))).flatMap((d) => [d.a, d.b]));
      list.push({ p: { ...e, tags: { ...t, 'building:part': 'yes', height: String(eavesOf(high)! + step.rise), 'roof:height': String(step.rise) } }, r: high.map(([x, z]) => [x - dx, z - dz] as Pt) });
      // What of the outline lies outside each side of the high house: its wings.
      list.shift();
      high.forEach((a, i) => {
        const wing = beyond(moved, a, high[(i + 1) % high.length]);
        if (wing.length > 2 && Math.abs(area(wing)) > 30) list.unshift({ p: { ...e, id: e.id + 0.5, tags: { ...t, height: String(eavesOf(wing, step.low) ?? step.low), 'roof:shape': 'flat' } }, r: wing.map(([x, z]) => [x - dx, z - dz] as Pt) });
      });
    }
    const slice = (whole_: (typeof list)[number], cut: Cut, depth: number): void => {
      const [ux, uz] = cut.along, len = 500;
      const line = (d: number, back: boolean): [Pt, Pt] => {
        const m: Pt = [ux * d, uz * d], [a, b]: [Pt, Pt] = [[m[0] + uz * len, m[1] - ux * len], [m[0] - uz * len, m[1] + ux * len]];
        return back ? [b, a] : [a, b];
      };
      const id = whole_.p.id, most = Math.max(...cut.eaves.map((h) => (typeof h === 'number' ? h : h[0])));
      const ring = whole_.r === raw ? moved : depth ? whole_.r.map(([x, z]) => [x + dx, z + dz] as Pt) : snapped(simplify(whole_.r.map(([x, z]) => [x + dx, z + dz] as Pt), 0.25));
      list.splice(list.indexOf(whole_), 1, ...cut.eaves.map((h, i) => {
        // What lies past the cut before it and short of the next.
        let piece = ring;
        if (i > 0) piece = beyond(piece, ...line(cut.at[i - 1], true));
        if (i < cut.at.length) piece = beyond(piece, ...line(cut.at[i], false));
        const [low, top] = typeof h === 'number' ? [h, h] : h;
        // The highest piece has the house's own number: its name hangs there.
        return { p: { ...whole_.p, id: low === most ? id : id + (i + 1) / 10 + depth / 100, tags: { ...whole_.p.tags, height: String(top), 'roof:height': String(top - low), 'roof:shape': shapeOf(top - low), 'building:part': 'cut' } }, r: piece.map(([x, z]) => [x - dx, z - dz] as Pt) };
      }));
      if (cut.then) slice(list.find((l) => l.p.id === id)!, cut.then, depth + 1);
    };
    for (const l of [...list]) if (CUT[l.p.id]) slice(l, CUT[l.p.id], 0);
    const out: Array<HousePart & { ring: Pt[] }> = [];
    for (const { p, r } of list) {
      const own = p.tags!;
      const ring = r === raw ? moved : own['building:part'] === 'cut' ? r.map(([x, z]) => [x + dx, z + dz] as Pt) : TOWER[p.id] ? TOWER[p.id] : own.man_made === 'tower' ? r.map(([x, z]) => [x + dx, z + dz] as Pt) : snapped(simplify(r.map(([x, z]) => [x + dx, z + dz] as Pt), 0.25));
      if (ring.length < 3) continue;
      const top = num(own.height);
      const known = eavesOf(ring, null, 4.5, fronts(ring)) ?? eavesOf(ring);
      // A house whose top OSM has well over its measured eaves has a roof between them, whatever its tags leave out.
      const over = p === e && top !== null && known !== null && !own['roof:shape'] ? top - (FRONT[e.id] ?? known) : 0;
      const form = over > 6 && over < 13 ? ROOF.mansard : over > 1.5 && over <= 6 ? ROOF.hipped : FORMS[own['roof:shape'] ?? ''] ?? ROOF.flat;
      const rise = form === ROOF.flat ? 0 : over > 1.5 && over < 13 ? over : num(own['roof:height']) ?? (num(own['roof:levels']) ?? 1) * 2.6;
      const levels = num(own['building:levels']);
      const front = FRONT[p.id] ?? (own['building:part'] === 'cut' ? top! - rise : undefined);
      const part = p !== e && top !== null && p.tags!.height !== undefined ? eavesOf(ring, top - rise) : null;
      const eaves = front ?? part ?? (top !== null && (p !== e || known === null) ? top - rise : known) ?? (levels ? levels * 3.5 + 1 : measured ?? heightOf(t));
      const [low, high] = HEIGHT[p.id] ?? [eaves, eaves + rise];
      // Hardly a house in the old town has a flat roof: where nothing says what it has, a low hipped one.
      const bare = !HEIGHT[p.id] && p === e && rise === 0 && !own['roof:shape'] && !own.height && size > 120 && low < 21;
      out.push({ id: p.id, ring, r: [], e: Math.round(low * 10), t: Math.round((bare ? low + 2.9 : high) * 10), f: HEIGHT[p.id] ? FORMS[shapeOf(high - low)] : bare ? ROOF.hipped : form, m: Math.round((num(own.min_height) ?? 0) * 10), b: [], c: colourOf(own) ?? colourOf(t), k: roofColour(own['roof:colour'] ?? t['roof:colour']) });
    }
    // Where a wall stands against a part as high, or higher, it starts over that part's eaves.
    for (const a of out) {
      a.b = a.ring.map((p, i) => {
        const q = a.ring[(i + 1) % a.ring.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        const out1: Pt = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len];
        return Math.min(...[0.12, 0.5, 0.88].map((s) => {
          const o: Pt = [p[0] + (q[0] - p[0]) * s + out1[0] * 0.6, p[1] + (q[1] - p[1]) * s + out1[1] * 0.6];
          return Math.max(a.m, ...out.filter((c) => c !== a && c.m <= a.m && inside(o, c.ring)).map((c) => c.e));
        }));
      });
    }
    // A part wholly under another at the same place is left out.
    const kept = out.filter((a) => !out.some((c) => c !== a && c.m <= a.m && c.e >= a.t && inside(within(a.ring), c.ring) && Math.abs(area(c.ring)) > Math.abs(area(a.ring))));
    houses.push({ house: { id: e.id, name: t.name, parts: kept.map(({ ring: _, ...p }) => p) }, mid, rings: kept.map((k) => k.ring) });
    report.push(`${e.id} x${Math.round(Math.min(...moved.map((p) => p[0])))}..${Math.round(Math.max(...moved.map((p) => p[0])))} z${Math.round(Math.min(...moved.map((p) => p[1])))}..${Math.round(Math.max(...moved.map((p) => p[1])))} ${t['addr:street'] ?? ''} ${t['addr:housenumber'] ?? ''} ${(t.name ?? '').padEnd(28)} ${Math.round(size)} m², ${kept.length} parts, moved ${Math.hypot(dx, dz).toFixed(1)} m, eaves ${measured?.toFixed(1) ?? 'not measured'}, OSM ${t.height ?? (t['building:levels'] ? `${t['building:levels']} levels` : 'none')}, drawn ${kept.map((k) => k.t / 10).join(' ').slice(0, 60)}`);
  }
}

/** A point inside a ring, also where its middle is not (an L). */
function within(r: Pt[]): Pt {
  const m = middle(r);
  if (inside(m, r)) return m;
  for (let i = 0; i < r.length; i++) {
    const [p, q] = [r[i], r[(i + 1) % r.length]], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const o: Pt = [(p[0] + q[0]) / 2 + ((q[1] - p[1]) / len) * 0.4, (p[1] + q[1]) / 2 - ((q[0] - p[0]) / len) * 0.4];
    if (inside(o, r)) return o;
  }
  return m;
}

function roofColour(c?: string): number | null {
  return colourOf({ 'building:colour': c ?? '' });
}

// The shops, cafes and hotels by their own names, each on the wall it lies behind, at the street.
const nodes = await overpass(`(node[shop][name](${near});node[amenity~"^(restaurant|cafe|fast_food|bar|pub|bank|pharmacy|ice_cream)$"][name](${near}););out;`, 'gbg-shops');
const signs: Array<[string, number, number, number, number, number]> = [];
for (const n of nodes) {
  const t = n.tags!;
  if (t.level && !/(^|;)0(;|$)/.test(t.level)) continue;
  const at = toGame(n.lat!, n.lon!);
  let best: { d: number; x: number; z: number; nx: number; nz: number; room: number } | null = null;
  for (const { house, rings } of houses) house.parts.forEach((p, k) => {
    if (p.m > 0 || BY_HAND.includes(house.id)) return;
    rings[k].forEach((a, i) => {
      const b = rings[k][(i + 1) % rings[k].length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (p.b[i] > 0 || p.e < 38 || len < 3.5) return;
      const s = Math.max(1.8, Math.min(len - 1.8, ((at[0] - a[0]) * (b[0] - a[0]) + (at[1] - a[1]) * (b[1] - a[1])) / len));
      const [x, z] = [a[0] + ((b[0] - a[0]) * s) / len, a[1] + ((b[1] - a[1]) * s) / len];
      const d = Math.hypot(at[0] - x, at[1] - z);
      if (!best || d < best.d) best = { d, x, z, nx: -(b[1] - a[1]) / len, nz: (b[0] - a[0]) / len, room: Math.min(len, 9) };
    });
  });
  const b = best as { d: number; x: number; z: number; nx: number; nz: number; room: number } | null;
  // Deeper in than this it lies in an arcade or a yard, with no wall of its own on the street.
  if (!b || b.d > 9 || signs.some((s) => Math.hypot(s[1] - b.x, s[2] - b.z) < 3.2)) continue;
  const r = (v: number) => Math.round(v * 100) / 100;
  signs.push([t.name, r(b.x), r(b.z), r(b.nx), r(b.nz), r(b.room)]);
}
signs.sort((a, b) => a[1] - b[1]);
writeJson('src/game/city/osm/signs.json', { license: LICENSE, format: 'bun scripts/gbg-houses.ts. The shops along the way by their names: name, x, z on the wall (meters, src/game/city/geo.ts), the way the wall faces (x, z), and how wide the sign may be. letters: for each of LETTERING in src/game/city/real/looks.ts the ends of its wall, the way it faces, and its eaves over the street.' }, { signs, letters: LETTERING.map(letter) });

/** The wall a name on a house hangs on: the longest facing its way, the outermost where two are as long. */
function letter({ house, faces, text }: (typeof LETTERING)[number]): number[] {
  let best: number[] = [], most = -Infinity;
  // The part of that number, or any of the house's where only the house has it.
  const own = houses.some((h) => h.house.parts.some((p) => p.id === house));
  for (const h of houses) h.house.parts.forEach((part, k) => {
    if ((own ? part.id : h.house.id) !== house) return;
    const ring = h.rings[k];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [nx, nz] = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
      const score = nx * faces[0] + nz * faces[1] < 0.75 || part.b[i] > part.e - 20 ? -Infinity : len + (a[0] + b[0]) * faces[0] * 0.25 + (a[1] + b[1]) * faces[1] * 0.25;
      if (score > most) [best, most] = [[...a, ...b, nx, nz, part.e / 10].map((v) => Math.round(v * 100) / 100), score];
    });
  });
  if (!best.length) throw new Error(`No wall for ${text}`);
  return best;
}

let count = 0;
for (const { key, rect } of cityTiles()) {
  const path = `${DIR}/${key}.json`;
  if (!existsSync(path)) continue;
  const f = JSON.parse(readFileSync(path, 'utf8')) as TileFile & { license: string; format: string };
  const [cx, cz] = f.middle;
  const own = houses.filter(({ house, mid: [x, z] }) => !BY_HAND.includes(house.id) && x >= rect.x0 && x < rect.x1 && z >= rect.z0 && z < rect.z1);
  // The plain buildings these stand in the place of, whichever square has them.
  const buildings = f.buildings.filter((b) => {
    const ring = unpack(b as number[], 3, (b.length - 3) / 2).map(([x, z]) => [x + cx, z + cz] as Pt);
    const m = within(ring);
    if (gone.some((r) => inside(m, r)) || houses.some(({ rings }) => rings.some((r) => inside(m, r)))) return false;
    // A house round a yard has its middle outside it: the same one, if most of its corners are a new house's too.
    return !houses.some(({ rings }) => ring.filter((c) => rings.some((r) => r.some((p) => Math.hypot(p[0] - c[0], p[1] - c[1]) < 3))).length > 0.7 * ring.length);
  });
  const lamps = city.lamps.filter(([x, z]) => x >= rect.x0 && x < rect.x1 && z >= rect.z0 && z < rect.z1 && DONE.some((d) => Math.hypot(x - d.at[0], z - d.at[1]) < d.reach + 25));
  if (!own.length && !lamps.length && buildings.length === f.buildings.length) continue;
  const { license: _, format, buildings: __, roads, areas, houses: ___, lamps: ____, ...head } = f;
  const note = ' houses and lamps: bun scripts/gbg-houses.ts (src/game/city/real/data.ts), the houses along the way from Centralstationen to Domkyrkan, whole, and the city\'s lamp posts there.';
  writeJson(path, { license: `${LICENSE}. ${BASKARTA}`, format: format.replace(note, '') + note, ...head, lamps: packed(lamps.map(([x, z]) => [x - cx, z - cz] as Pt)) }, {
    buildings, roads, areas,
    houses: own.map(({ house, rings }) => ({ ...house, parts: house.parts.map((p, i) => ({ ...p, r: packRing(rings[i].map(([x, z]) => [x - cx, z - cz] as Pt)) })) })),
  });
  count += own.length;
}
console.log(report.join('\n'));
console.log(`${signs.length} shop signs of ${nodes.length} shops`);
console.log(`${count} houses of ${houses.length} written, ${report.filter((r) => !r.includes('not measured')).length} measured`);
