// The houses along the way from Centralstationen to Domkyrkan as they stand: each part's walls laid from the facade
// sheet with its own ground floor and storeys (`looks.ts`), and the roof it really has. One layer a square, with the
// roofs and trim in the square's own stone layer, so a whole street costs no more draw calls than before.

import { DoubleSide, Mesh, MeshBasicMaterial, ShapeUtils, Vector2, Vector3 } from 'three';
import { hash01 } from '../../clock';
import { MeshBuilder } from '../../gfx/builder';
import { rgb, scale, type RGB } from '../../gfx/color';
import type { Physics, StaticCollider } from '../../physics';
import type { Section } from '../../world/section';
import { FACADES } from '../evening/style';
import { STREET_Y } from '../geo';
import { type House, type HousePart, ROOF } from './data';
import { layExtras } from './extras';
import { LOOKS, type Look } from './looks';
import { GLASS_AT, GREYS, GROUNDS, STOREYS, type Storey } from './rows';
import { BAY, facadeSheet, GROUND_ROW, rowOf } from './sheet';

const GROUND_H = 4;
const STOREY = 3.5;
/** Of the windows upstairs, how many are lit at night without the evening look. */
const LIT = 0.3;
const WINDOW_LIGHT = [0xffd89a, 0xfff0c8, 0xffc574, 0xf4e6d0];
const PLASTER = [0xe3d3a8, 0xd9c9a4, 0xe6dcc6, 0xcdbf9f, 0xdcc08a, 0xd8ccb8];
const ROOFS = [0x7d8a86, 0x55585a, 0x86a899, 0x6b4a3c];
const WHITE: RGB = [1, 1, 1];

/** What a wall of the houses is, for the street's signs and lights. */
export interface RealWall { a: Vector2; b: Vector2; n: Vector2 }

const ringArea = (r: Vector2[]) => r.reduce((s, p, i) => s + p.x * r[(i + 1) % r.length].y - r[(i + 1) % r.length].x * p.y, 0) / 2;
const facing = (p: Vector2, q: Vector2) => { const len = p.distanceTo(q) || 1; return new Vector2(-(q.y - p.y) / len, (q.x - p.x) / len); };

/** A ring's corners, from what the file has (`packRing`), laid from the square's middle. */
export function ringOf(part: HousePart, cx: number, cz: number): Vector2[] {
  const out: Vector2[] = [];
  let [x, z] = [0, 0];
  for (let i = 0; i < part.r.length; i += 2) {
    x += part.r[i];
    z += part.r[i + 1];
    out.push(new Vector2(x / 10 + cx, z / 10 + cz));
  }
  return out;
}

/** The smallest rectangle round a ring that lies along one of its sides, its long side first; and how much of it the ring fills. */
export function boxOf(ring: Vector2[]): { corners: Vector2[]; fills: number } {
  let best = { corners: ring, size: Infinity };
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], d = q.clone().sub(p);
    if (d.length() < 1) return;
    d.normalize();
    const n = new Vector2(-d.y, d.x);
    const us = ring.map((c) => c.dot(d)), vs = ring.map((c) => c.dot(n));
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    const size = (u1 - u0) * (v1 - v0);
    if (size >= best.size) return;
    const at = (u: number, v: number) => d.clone().multiplyScalar(u).addScaledVector(n, v);
    const c = [at(u0, v0), at(u0, v1), at(u1, v1), at(u1, v0)];
    best = { corners: u1 - u0 > v1 - v0 ? [c[3], c[0], c[1], c[2]].reverse() : c, size };
  });
  let corners = best.corners;
  if (corners.length === 4 && corners[0].distanceTo(corners[1]) < corners[1].distanceTo(corners[2])) corners = [corners[1], corners[2], corners[3], corners[0]];
  return { corners, fills: Math.abs(ringArea(ring)) / best.size };
}

/** A ring drawn in by `by` on every side, or null where that turns it inside out. */
export function drawnIn(ring: Vector2[], by: number): Vector2[] | null {
  const n = ring.length;
  const out = ring.map((p, i) => {
    const m = facing(ring[(i + n - 1) % n], p).add(facing(p, ring[(i + 1) % n]));
    const half = m.length() / 2;
    return half < 0.2 ? p.clone() : p.clone().addScaledVector(m.normalize(), -Math.min(by / half, by * 2.5));
  });
  const [was, is] = [ringArea(ring), ringArea(out)];
  if (Math.sign(was) !== Math.sign(is) || Math.abs(is) < 0.02 * Math.abs(was)) return null;
  // Every side still runs the way it did.
  for (let i = 0; i < n; i++) if (out[(i + 1) % n].clone().sub(out[i]).dot(ring[(i + 1) % n].clone().sub(ring[i])) < 0) return null;
  return out;
}

export interface HousesBuilt { colliders: StaticCollider[]; windows: Mesh | null; walls: RealWall[] }

/**
 * Builds a square's real houses into its section, a few at a time.
 * @param evening in the evening look, where a shop throws its light; without it the lit windows are a mesh of their own
 */
export function* houseSteps(s: Section, physics: Physics, houses: House[], cx: number, cz: number, phone: boolean, evening: ((x: number, z: number) => void) | null): Generator<void, HousesBuilt> {
  const colliders: StaticCollider[] = [];
  const walls: RealWall[] = [];
  const lit = evening || s.dry ? null : new MeshBuilder();
  const sheet = s.dry ? s.lit : s.artLayer(facadeSheet(phone, !evening));
  for (const [k, house] of houses.entries()) {
    for (const part of house.parts) part_(house, part);
    if (k % 3 === 2) yield;
  }
  let windows: Mesh | null = null;
  if (lit?.vertexCount) {
    const geo = lit.build();
    geo.deleteAttribute('normal');
    windows = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: DoubleSide }));
    windows.position.set(cx, 0, cz);
    s.extras.add(windows);
  }
  return { colliders, windows, walls };

  function part_(house: House, part: HousePart): void {
    const ring = ringOf(part, cx, cz);
    const seed = part.id % 100_003;
    const chance = (salt: number, n = 0) => hash01(seed * 131 + n, salt);
    const look: Look = LOOKS[part.id] ?? LOOKS[house.id] ?? plainLook(part, chance);
    const [eaves, top] = [part.e / 10, part.t / 10];
    const real = STOREYS.indexOf(look.row as Storey);
    const row = real >= 0 ? FACADES.length + real : FACADES.findIndex((f) => f.id === look.row);
    // Rows painted after a house have its colours in them; the others are greys.
    const tint = real >= 0 && !GREYS.includes(look.row) ? WHITE : rgb(look.colour ?? part.c ?? PLASTER[Math.floor(chance(901) * PLASTER.length)]);
    const groundTint = look.ground && GREYS.includes(look.ground) ? rgb(look.groundColour ?? look.colour ?? part.c ?? 0xb9b1a2) : WHITE;
    const topRow = look.top ? FACADES.length + STOREYS.indexOf(look.top) : row;
    const groundH = look.groundH ?? GROUND_H;
    const roofPaint = rgb(look.roof ?? part.k ?? ROOFS[Math.floor(chance(902) * ROOFS.length)]);
    const grounded = part.m === 0 && !!look.ground && eaves > groundH - 0.7;
    const floors = look.storeys ?? Math.max(1, Math.round((eaves - (grounded ? groundH : 0)) / STOREY));
    const foot = grounded ? Math.min(groundH, eaves) : part.m / 10;
    const levels = eaves - foot > 1 ? Array.from({ length: floors + 1 }, (_, i) => foot + ((eaves - foot) * i) / floors) : [];
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], len = p.distanceTo(q);
      if (len < 0.05) return;
      const n = facing(p, q);
      const from = part.b[i] / 10;
      if (part.m === 0) {
        // Solid up to over one's head, whatever stands beside it.
        if (from < 3) {
          colliders.push(physics.turnedBox({ x: (p.x + q.x) / 2, y: STREET_Y + 3, z: (p.y + q.y) / 2 }, { x: len / 2, y: 3.5, z: 0.25 }, Math.atan2(-(q.y - p.y), q.x - p.x)));
          walls.push({ a: p, b: q, n });
        }
      }
      if (from > eaves - 0.25) return;
      const at = (t: number, h: number, out = 0) => new Vector3(p.x + ((q.x - p.x) * t) / len + n.x * out, STREET_Y + h, p.y + ((q.y - p.y) * t) / len + n.y * out);
      const bays = Math.max(1, Math.round(len / (look.bay ?? BAY)));
      const lay = (y0: number, y1: number, r: number, u0: number, storey: Storey | null, share: number) => {
        const [v0, v1] = rowOf(r);
        // Cut by the roof next door: the storey's lower part is not there.
        const low = Math.max(y0, from);
        if (low > y1 - 0.05) return;
        const v = v0 + ((v1 - v0) * (low - y0)) / (y1 - y0);
        const u1 = len < 1.4 ? u0 + 0.015 : u0 + (bays / 4) * share;
        sheet.quad(at(0, low), at(len, low), at(len, y1), at(0, y1), r >= GROUND_ROW ? groundTint : tint, { uvs: [[u0, v], [u1, v], [u1, v1], [u0, v1]] });
        if (!lit || !storey || low > y0 || len < 1.4) return;
        const [l, rr, b, t] = GLASS_AT[storey];
        for (let m = 0; m < bays; m++) {
          if (hash01(seed * 31 + i * 977 + m, 903 + Math.round(y0 * 10)) > LIT) continue;
          const w = len / bays, h = y1 - y0;
          const f = (x: number, y: number) => at((m + x) * w, y0 + y * h, 0.04).sub(new Vector3(cx, 0, cz));
          lit.quad(f(l, b), f(rr, b), f(rr, t), f(l, t), rgb(WINDOW_LIGHT[Math.floor(hash01(m + i * 13, 904) * 4)]));
        }
      };
      if (part.m === 0 && from === 0) s.lit.quad(at(0, -0.5), at(len, -0.5), at(len, 0.02), at(0, 0.02), rgb(0x4a4742));
      if (grounded) {
        lay(0, foot, GROUND_ROW + GROUNDS.indexOf(look.ground!), Math.floor(chance(905, i) * 8) / 4, null, 1);
        const shows = look.ground === 'shopfront' || look.ground === 'brass' || look.ground === 'veranda' || look.ground === 'arcade';
        if (lit && shows && from === 0 && len > 3) {
          const f = (t: number, h: number) => at(t, h, 0.04).sub(new Vector3(cx, 0, cz));
          for (let m = 0; m < bays; m++) if (hash01(seed * 17 + i * 53 + m, 909) < 0.8) lit.quad(f(((m + 0.08) * len) / bays, foot * 0.16), f(((m + 0.92) * len) / bays, foot * 0.16), f(((m + 0.92) * len) / bays, foot * 0.7), f(((m + 0.08) * len) / bays, foot * 0.7), rgb(0xe8c68c));
        }
        if (evening && from === 0 && look.ground !== 'plainDoors' && look.ground !== 'rustic') for (let t = 3; t < len; t += 7) evening(p.x + ((q.x - p.x) * t) / len + n.x * 1.6, p.y + ((q.y - p.y) * t) / len + n.y * 1.6);
      }
      for (let j = 0; j + 1 < levels.length; j++) {
        const last = j + 2 === levels.length;
        const r = last ? topRow : row;
        const name = r >= FACADES.length ? STOREYS[r - FACADES.length] : null;
        lay(levels[j], levels[j + 1], r, Math.floor(chance(906, i * 40 + j) * 90), name, 1);
      }
      // The cornice under the roof.
      if (len > 1.4 && eaves > 6 && from < eaves - 1) {
        const paint = real >= 0 && look.row.startsWith('eggers') ? rgb(0xf6efdc) : part.f === ROOF.flat ? scale(tint === WHITE ? rgb(0x8d8578) : tint, 0.9) : scale(roofPaint, 0.9);
        s.lit.quad(at(0, eaves - 0.35, 0.4), at(len, eaves - 0.35, 0.4), at(len, eaves + 0.12, 0.45), at(0, eaves + 0.12, 0.45), paint);
        s.lit.quad(at(0, eaves - 0.55), at(len, eaves - 0.55), at(len, eaves - 0.35, 0.4), at(0, eaves - 0.35, 0.4), scale(paint, 0.55));
        s.lit.quad(at(0, eaves + 0.12, 0.45), at(len, eaves + 0.12, 0.45), at(len, eaves + 0.12), at(0, eaves + 0.12), paint);
      }
    });
    roof(part, ring, eaves, top, roofPaint, tint === WHITE ? rgb(look.row === 'station' ? 0xb0925f : 0xb9b1a2) : tint, look);
    if (look.extras) layExtras(s, ring, eaves, look.extras, phone, !!evening);
  }

  /** Two triangles or more facing the sky. */
  function flat(ring: Vector2[], y: number, paint: RGB): void {
    const v = ring.map((p) => new Vector3(p.x, y, p.y));
    for (const [i, j, l] of ShapeUtils.triangulateShape(ring, [])) up(v[i], v[j], v[l], paint);
  }

  function up(p: Vector3, q: Vector3, t: Vector3, paint: RGB): void {
    if ((q.z - p.z) * (t.x - p.x) - (q.x - p.x) * (t.z - p.z) >= 0) s.lit.tri(p, q, t, paint);
    else s.lit.tri(p, t, q, paint);
  }

  function roof(part: HousePart, ring: Vector2[], eaves: number, top: number, paint: RGB, gable: RGB, look: Look): void {
    const y = STREET_Y + eaves, rise = top - eaves;
    const box = boxOf(ring);
    let crown: Vector2[] | null = null;
    if (part.f === ROOF.flat || rise < 0.3) {
      flat(ring, y + 0.02, paint);
      if (look.crest) crown = ring;
    } else if (part.f !== ROOF.mansard && box.fills > 0.86 && box.corners.length === 4) {
      // A ridge along the middle: to the gables, or stopping short of hipped ends.
      const [a, b, c, d] = box.corners;
      const long = a.distanceTo(b), short = b.distanceTo(c);
      const end = part.f === ROOF.hipped ? Math.min(rise > short * 0.3 ? 0.27 : 0.42, (short * 0.45) / long) : 0;
      const [m0, m1] = [a.clone().add(d).multiplyScalar(0.5), b.clone().add(c).multiplyScalar(0.5)];
      const [r0, r1] = [m0.clone().lerp(m1, end), m1.clone().lerp(m0, end)].map((v) => new Vector3(v.x, y + rise, v.y));
      const [A, B, C, D] = [a, b, c, d].map((v) => new Vector3(v.x, y + 0.1, v.y));
      const shade = scale(paint, 0.88);
      up(A, B, r1, paint); up(A, r1, r0, paint);
      up(C, D, r0, shade); up(C, r0, r1, shade);
      up(B, C, r1, end ? scale(paint, 0.94) : gable); up(D, A, r0, end ? scale(paint, 0.94) : gable);
      if (look.crest) crest(new Vector2(r0.x, r0.z), new Vector2(r1.x, r1.z), y + rise);
    } else {
      // Steep all round to a flat or gently sloping top, as deep as the house allows.
      let inner: Vector2[] | null = null, deep = 0;
      for (deep of part.f === ROOF.mansard ? [rise * 0.55, rise * 0.35, 0.8] : [rise * 1.5, rise, rise * 0.6, 0.8]) if ((inner = drawnIn(ring, deep))) break;
      if (!inner) { flat(ring, y + 0.02, paint); return; }
      ring.forEach((p, i) => {
        const j = (i + 1) % ring.length, q = ring[j];
        const n = facing(p, q);
        const v = [new Vector3(p.x, y + 0.1, p.y), new Vector3(q.x, y + 0.1, q.y), new Vector3(inner![j].x, y + rise, inner![j].y), new Vector3(inner![i].x, y + rise, inner![i].y)];
        s.lit.quad(v[0], v[1], v[2], v[3], scale(paint, 0.86 + 0.14 * Math.abs(n.x)));
        const len = p.distanceTo(q);
        // Dormers: a small lit window under a roof of its own.
        if (look.dormers && len > look.dormers) for (let t = look.dormers / 2; t < len; t += look.dormers) {
          const [x, z] = [p.x + ((q.x - p.x) * t) / len, p.y + ((q.y - p.y) * t) / len];
          const [dx, dz] = [(q.x - p.x) / len, (q.y - p.y) / len];
          const f = (w: number, h: number, out: number) => new Vector3(x + dx * w - n.x * out, y + h, z + dz * w - n.y * out);
          const [h0, h1, near, far] = [rise * 0.18, rise * 0.62, deep * 0.08, deep * 0.62];
          s.lit.quad(f(-0.8, h0, near), f(0.8, h0, near), f(0.8, h1, near), f(-0.8, h1, near), look.dormer ? rgb(look.dormer) : scale(paint, 1.12));
          s.lit.quad(f(-0.5, h0 + 0.2, near - 0.04), f(0.5, h0 + 0.2, near - 0.04), f(0.5, h1 - 0.2, near - 0.04), f(-0.5, h1 - 0.2, near - 0.04), rgb(0x39424c));
          s.lit.quad(f(-0.9, h1, near - 0.1), f(0.9, h1, near - 0.1), f(0.9, h1 + 0.1, far), f(-0.9, h1 + 0.1, far), paint);
          for (const w of [-0.8, 0.8]) s.lit.tri(f(w, h0, near), f(w, h1, near), f(w, h1, far), scale(paint, 0.8));
        }
      });
      flat(inner, y + rise, scale(paint, 0.95));
      crown = look.crest ? inner : null;
    }
    if (crown) crown.forEach((p, i) => crest(p, crown![(i + 1) % crown!.length], y + rise));
  }

  /** Iron cresting along a roof's edge: a rail, and a spike every couple of meters. */
  function crest(p: Vector2, q: Vector2, y: number): void {
    const len = p.distanceTo(q);
    if (len < 2) return;
    const iron = rgb(0x3b4744);
    const at = (t: number, h: number) => new Vector3(p.x + ((q.x - p.x) * t) / len, y + h, p.y + ((q.y - p.y) * t) / len);
    s.lit.quad(at(0, 0.36), at(len, 0.36), at(len, 0.46), at(0, 0.46), iron);
    for (let t = 0; t <= len; t += 2.4) s.lit.tri(at(t - 0.12, -0.1), at(t + 0.12, -0.1), at(t, 0.85), iron);
  }
}

/** A house nobody has described yet: a facade that suits its height, and a ground floor of shops or doors. */
function plainLook(part: HousePart, chance: (salt: number) => number): Look {
  const height = part.e / 10;
  const suits = FACADES.map((f) => (f.id !== 'glass' && f.id !== 'office' && height >= f.from && height <= f.to ? f.weight : 0));
  let left = chance(907) * suits.reduce((a, b) => a + b, 0);
  const row = FACADES[suits.findIndex((w) => w > 0 && (left -= w) <= 0)]?.id ?? 'plaster';
  return { row, ground: height > 7 ? (chance(908) < 0.65 ? 'shopfront' : 'plainDoors') : undefined };
}
