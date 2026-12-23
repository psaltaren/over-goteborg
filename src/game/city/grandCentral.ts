// Göteborg Grand Central's station hall (2026), over the platforms of Göteborgs Central: two thousand square meters
// under eight meters of timber ceiling, great round arches of pale wood across it, two light courts up through the
// offices, and the escalators down to the tracks. Laid after Jernhusen's published floor plans (the courts' size and
// place, the stepped north side), Trafikverket's map of the ways up and pictures of the finished hall. The shops' names
// are made up. It counts as under the street (`CityWorld.under`): the city outside is neither built nor seen from here,
// so that one walks from the doors to the trains without a break.

import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Vector3, type Texture } from 'three';
import { MeshBuilder } from '../gfx/builder';
import { rgb, scale, type RGB } from '../gfx/color';
import { FONT, fitText } from '../gfx/signs';
import type { Physics, StaticCollider } from '../physics';
import { Section } from '../world/section';
import { STREET_Y } from './geo';
import { DOWN, face, glass, Signs, v } from './laid';

interface Box { x0: number; x1: number; z0: number; z1: number }

/** The hall's floor: the nave, the wide end over the platforms, and the ways out north and south. */
export const ROOMS: Box[] = [
  { x0: 18, x1: 62, z0: -14, z1: 6 },
  { x0: 62, x1: 104, z0: -19, z1: 14 },
  { x0: 47, x1: 57, z0: 6, z1: 14 },
  { x0: 47, x1: 57, z0: -19, z1: -14 },
];
/** The nave's middle line and half its width: the arches spring from its sides. */
const NAVE = { z: -4, half: 10 };
const HIGH = 8;
/** The light courts, open up through the offices to a glass roof. */
const COURTS: Box[] = [{ x0: 35.5, x1: 56.5, z0: -10, z1: 2 }, { x0: 67, x1: 80, z0: -9, z1: 1 }];
const COURT_TOP = 19;
/** Where the great arches stand across the nave. */
const RIBS = [26.5, 35, 57, 66.5, 80.5, 99.5];

/** The ways out: the middle of each inside (x, z), the way out of it, where it is stepped into from the street, and where one comes out. */
export const HALL_DOORS = [
  { id: 'east', x: 18, z: NAVE.z, nx: -1, nz: 0, door: { x: 16.9, z: NAVE.z }, out: { x: 14.4, z: NAVE.z }, way: 'Ånglokstorget' },
  { id: 'north', x: 52, z: 14, nx: 0, nz: 1, door: { x: 52.2, z: 19.7 }, out: { x: 52.2, z: 22.4 }, way: 'Bergslagsparken' },
  { id: 'south', x: 52, z: -19, nx: 0, nz: -1, door: { x: 51.6, z: -27.7 }, out: { x: 51.6, z: -30.4 }, way: 'Nils Ericson Terminalen' },
] as const;

/** Whether (`x`, `z`) is on the hall's floor, so far from its walls. */
export const inRooms = (x: number, z: number, margin = 0) => [[0, 0], [margin, 0], [-margin, 0], [0, margin], [0, -margin]].every(([a, b]) => ROOMS.some((r) => inside(r, x + a, z + b)));
const inside = (b: Box, x: number, z: number) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;

const WOOD = rgb(0xffffff), PALE = rgb(0xd9c3a0), DEEP = rgb(0x8a6a45), BLACK = rgb(0x1c1c1e), GLOW = rgb(0xffeccb);
const LAMP = { warm: rgb(0xffe0b4), hall: rgb(0xfff1dc), shop: rgb(0xffd9a0) };

let textures: { slats: Texture; brick: Texture; stone: Texture; blocks: Texture } | null = null;
/** Made once and kept, as the platforms' are: their materials are shared. */
function surfaces(): NonNullable<typeof textures> {
  if (textures) return textures;
  const make = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): Texture => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d')!);
    const t = new CanvasTexture(canvas);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  // The same grain every time it is drawn.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  textures = {
    // A meter of pine slats with dark joints between them.
    slats: make(128, 128, (ctx) => {
      for (let y = 0; y < 128; y += 8) {
        const k = 0.9 + random() * 0.14;
        ctx.fillStyle = `rgb(${Math.round(206 * k)}, ${Math.round(160 * k)}, ${Math.round(108 * k)})`;
        ctx.fillRect(0, y, 128, 8);
        ctx.fillStyle = '#4a3422';
        ctx.fillRect(0, y, 128, 2);
      }
    }),
    // Reused brick, yellow and grey: a meter across, twelve courses.
    brick: make(256, 192, (ctx) => {
      ctx.fillStyle = '#a59a88';
      ctx.fillRect(0, 0, 256, 192);
      for (let r = 0; r < 12; r++) for (let c = -1; c < 4; c++) {
        const k = 0.8 + random() * 0.3, grey = random() * 0.5;
        const [a, b, d] = [208, 182, 142].map((n) => Math.round((n * (1 - grey) + 172 * grey) * k));
        ctx.fillStyle = `rgb(${a}, ${b}, ${d})`;
        ctx.fillRect(c * 64 + (r % 2) * 32 + 1, r * 16 + 1, 61, 13);
      }
    }),
    // Pale stone in slabs of a meter, with chips in it.
    stone: make(256, 256, (ctx) => {
      ctx.fillStyle = '#cfc8bb';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 900; i++) {
        const k = 150 + Math.round(random() * 90);
        ctx.fillStyle = `rgba(${k}, ${k - 6}, ${k - 18}, 0.35)`;
        ctx.fillRect(random() * 256, random() * 256, 1 + random() * 3, 1 + random() * 3);
      }
      ctx.fillStyle = '#a9a296';
      ctx.fillRect(0, 0, 256, 2);
      ctx.fillRect(0, 0, 2, 256);
    }),
    // Glass blocks in the floor, lit from the tracks below.
    blocks: make(128, 128, (ctx) => {
      ctx.fillStyle = '#7d8280';
      ctx.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        const k = 0.86 + random() * 0.14;
        ctx.fillStyle = `rgb(${Math.round(196 * k)}, ${Math.round(222 * k)}, ${Math.round(214 * k)})`;
        ctx.fillRect(x * 32 + 3, y * 32 + 3, 26, 26);
      }
    }),
  };
  return textures;
}

/** Lit text on black with a clock's time, or a clock's face: a canvas of its own on a plane. */
function picture(w: number, h: number, px: [number, number], draw: (ctx: CanvasRenderingContext2D) => void): Mesh {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = px;
  draw(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: texture }));
}

/** The next trains, as the timetable from 13 December 2026 has them: Alingsås, Älvängen and further, every half hour. */
const TRAINS: Array<[number, string, string]> = [[4, 'Alingsås', '21'], [9, 'Älvängen', '23'], [17, 'Vänersborg', '24'], [24, 'Älvängen', '23'], [34, 'Alingsås', '21'], [39, 'Älvängen', '23'], [47, 'Uddevalla', '24'], [54, 'Älvängen', '23']];

/**
 * @param wells the openings in the floor over the escalators from the platforms, which land at their west ends (`x1`)
 * @param clock the time of day in minutes when it is built, for the board and the clock, and whether it is dark out
 */
export function* stationHall(colliders: StaticCollider[], physics: Physics, wells: Box[], clock: number): Generator<void, Section> {
  const s = new Section('gc-hall', rgb(0x857b6c));
  const t = surfaces(), G = STREET_Y, top = G + HIGH;
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => colliders.push(physics.box({ x: x0, y: y0, z: z0 }, { x: x1, y: y1, z: z1 }));
  const slats = s.artLayer(t.slats), brick = s.artLayer(t.brick), stone = s.artLayer(t.stone), blocks = s.artLayer(t.blocks);
  const dark = clock < 8.5 * 60 || clock > 15.5 * 60;
  const sky = dark ? rgb(0x1b2740) : rgb(0xcfdcea);
  /** A quad with a texture laid by the meter along `du` and `dv`. */
  const laid = (b: MeshBuilder, a: Vector3, du: Vector3, dv: Vector3, paint: RGB = WOOD, per = 1) => {
    const [w, h] = [du.length(), dv.length()], nu = Math.max(1, Math.ceil(w / 2.5)), nv = Math.max(1, Math.ceil(h / 2.5));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const p = (k: number, l: number) => a.clone().addScaledVector(du, k / nu).addScaledVector(dv, l / nv);
      const uv = (k: number, l: number): [number, number] => [(k * w) / nu / per, (l * h) / nv / per];
      b.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), paint, { uvs: [uv(i, j), uv(i + 1, j), uv(i + 1, j + 1), uv(i, j + 1)] });
    }
  };

  // The floor and the ceiling, in the squares every edge draws; walls wherever a square ends outside.
  const all = [...ROOMS, ...COURTS, ...wells];
  const xs = [...new Set(all.flatMap((b) => [b.x0, b.x1]))].sort((a, b) => a - b), zs = [...new Set(all.flatMap((b) => [b.z0, b.z1]))].sort((a, b) => a - b);
  const room = (x: number, z: number) => ROOMS.some((b) => inside(b, x, z));
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
    const [x0, x1, z0, z1] = [xs[i], xs[i + 1], zs[j], zs[j + 1]], mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    if (!room(mx, mz)) continue;
    if (!wells.some((w) => inside(w, mx, mz))) {
      laid(stone, v(x0, G, z1), v(x1 - x0, 0, 0), v(0, 0, z0 - z1), rgb(0xe8e2d6));
      box(x0, G - 0.4, z0, x1, G, z1);
    }
    if (!COURTS.some((c) => inside(c, mx, mz))) laid(slats, v(x0, top, z0), v(x1 - x0, 0, 0), v(0, 0, z1 - z0));
    for (const [nx, nz] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      if (room(mx + nx * ((x1 - x0) / 2 + 0.05), mz + nz * ((z1 - z0) / 2 + 0.05))) continue;
      const a = nx ? v(nx < 0 ? x0 : x1, G, z0) : v(x0, G, nz < 0 ? z0 : z1), along = nx ? v(0, 0, z1 - z0) : v(x1 - x0, 0, 0);
      laid(brick, a, along, v(0, HIGH, 0));
      box(Math.min(a.x, a.x + along.x) - (nx < 0 ? 0.5 : 0), G, Math.min(a.z, a.z + along.z) - (nz < 0 ? 0.5 : 0), Math.max(a.x, a.x + along.x) + (nx > 0 ? 0.5 : 0), top, Math.max(a.z, a.z + along.z) + (nz > 0 ? 0.5 : 0));
    }
    yield;
  }
  // The strips of glass blocks over the middle tracks.
  for (let x = 24; x < 82; x += 7) laid(blocks, v(x, G + 0.012, NAVE.z + 1.4), v(4.6, 0, 0), v(0, 0, -2.8), rgb(0xffffff));
  for (let x = 24; x < 82; x += 7) s.light(x + 2.3, G + 0.5, NAVE.z, rgb(0xdff2ea), 0.35, 4);

  // The great arches: a round opening in a wall of pale timber, its edge a deep band.
  const N = 22, R = NAVE.half - 0.35, rise = HIGH - 0.75;
  for (const x of RIBS) {
    const curve = Array.from({ length: N + 1 }, (_, k) => { const g = (k / N) * Math.PI; return [NAVE.z - Math.cos(g) * R, G + Math.sin(g) ** 0.8 * rise] as const; });
    for (let k = 0; k < N; k++) {
      const [z0, y0] = curve[k], [z1, y1] = curve[k + 1];
      for (const side of [-0.45, 0.45]) {
        face(s.lit, v(x + side, y0, z0), v(x + side, y1, z1), v(x + side, top, z1), v(x + side, top, z0), v(side, 0, 0), PALE, 1.4);
        // The band along the opening, a little proud of the wall.
        const out = (z: number, y: number) => { const g = Math.atan2(y - G, z - NAVE.z); return v(x + side * 1.12, Math.min(top - 0.02, y + Math.sin(g) * 0.4), z + Math.cos(g) * 0.4); };
        face(s.lit, v(x + side * 1.12, y0, z0), v(x + side * 1.12, y1, z1), out(z1, y1), out(z0, y0), v(side, 0, 0), scale(PALE, 1.12), 2);
      }
      face(s.lit, v(x - 0.5, y0, z0), v(x + 0.5, y0, z0), v(x + 0.5, y1, z1), v(x - 0.5, y1, z1), v(0, G + 2 - (y0 + y1) / 2, NAVE.z - (z0 + z1) / 2), scale(PALE, 0.92), 2);
    }
    for (const [za, zb] of [[NAVE.z - NAVE.half, NAVE.z - R + 0.5], [NAVE.z + R - 0.5, NAVE.z + NAVE.half]]) {
      box(x - 0.5, G, za, x + 0.5, top, zb);
      s.lit.box({ x: x - 0.5, y: G, z: za }, { x: x + 0.5, y: G + 2.6, z: zb }, PALE, ['ny']);
    }
    for (const z of [NAVE.z - 8.6, NAVE.z + 8.6]) s.light(x + 0.9, G + 0.6, z, LAMP.warm, 0.7, 6);
    yield;
  }

  // The light courts: fins of timber up past the offices' windows, white hoops and glass over them, lamps hung in clusters.
  for (const c of COURTS) {
    const Y = G + COURT_TOP;
    for (const [ax, az, bx, bz, nx, nz] of [[c.x0, c.z0, c.x1, c.z0, 0, 1], [c.x0, c.z1, c.x1, c.z1, 0, -1], [c.x0, c.z0, c.x0, c.z1, 1, 0], [c.x1, c.z0, c.x1, c.z1, -1, 0]] as const) {
      const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len, n = Math.round(len / 1.15);
      s.lit.box({ x: Math.min(ax, bx) - 0.2, y: top - 0.55, z: Math.min(az, bz) - 0.2 }, { x: Math.max(ax, bx) + 0.2, y: top + 0.4, z: Math.max(az, bz) + 0.2 }, PALE);
      for (let k = 0; k < n; k++) {
        const p = (d: number, y: number) => v(ax + ux * d * (len / n), y, az + uz * d * (len / n));
        for (let f = 0; f < 3; f++) {
          const y0 = top + 0.4 + f * 3.4, lit = ((k * 7 + f * 5 + Math.round(c.x0)) % 9) < 4;
          const q = [p(k, y0 + 0.5), p(k + 1, y0 + 0.5), p(k + 1, y0 + 3.4), p(k, y0 + 3.4)] as const;
          s.unlit.quad(...q, lit ? rgb(0xd9a868) : dark ? rgb(0x232830) : rgb(0x8fa0ab));
          face(s.lit, p(k, y0), p(k + 1, y0), p(k + 1, y0 + 0.5), p(k, y0 + 0.5), v(nx, 0, nz), DEEP, 4);
        }
        const m = p(k, 0);
        s.lit.box({ x: m.x + Math.min(0, nx * 0.42) - Math.abs(nz) * 0.09, y: top + 0.2, z: m.z + Math.min(0, nz * 0.42) - Math.abs(nx) * 0.09 }, { x: m.x + Math.max(0, nx * 0.42) + Math.abs(nz) * 0.09, y: Y, z: m.z + Math.max(0, nz * 0.42) + Math.abs(nx) * 0.09 }, rgb(0xb89468), ['ny'], 3);
      }
    }
    // The roof: a shallow vault across the court.
    const M = 8, mz = (c.z0 + c.z1) / 2, half = (c.z1 - c.z0) / 2;
    const hoop = (k: number) => { const g = (k / M) * 2 - 1; return [mz + g * half, Y + (1 - g * g) * 2] as const; };
    const bays = Math.round((c.x1 - c.x0) / 3);
    for (let i = 0; i <= bays; i++) {
      const x = c.x0 + ((c.x1 - c.x0) * i) / bays;
      for (let k = 0; k < M; k++) {
        const [z0, y0] = hoop(k), [z1, y1] = hoop(k + 1);
        if (i < bays) { const e = c.x0 + ((c.x1 - c.x0) * (i + 1)) / bays; s.unlit.quad(v(x, y0 + 0.2, z0), v(e, y0 + 0.2, z0), v(e, y1 + 0.2, z1), v(x, y1 + 0.2, z1), sky); s.lit.box({ x, y: y0 + 0.05, z: z0 - 0.04 }, { x: e, y: y0 + 0.15, z: z0 + 0.04 }, rgb(0xcfcac0), [], 6); }
        for (const side of [-0.15, 0.15]) face(s.lit, v(x + side, y0 - 0.35, z0), v(x + side, y1 - 0.35, z1), v(x + side, y1 + 0.15, z1), v(x + side, y0 + 0.15, z0), v(side, 0, 0), rgb(0xe9e4da), 6);
        face(s.lit, v(x - 0.15, y0 - 0.35, z0), v(x + 0.15, y0 - 0.35, z0), v(x + 0.15, y1 - 0.35, z1), v(x - 0.15, y1 - 0.35, z1), DOWN, rgb(0xe9e4da), 6);
      }
    }
    for (let x = c.x0 + 4; x < c.x1 - 2; x += 6.3) {
      cluster(x, G + 9.6, mz, Y);
      s.light(x, G + 9.2, mz, LAMP.hall, 1.25, 17);
      s.light(x, G + 15, mz, LAMP.warm, 0.8, 12);
    }
    yield;
  }

  /** Six white globes on black arms round a stem. */
  function cluster(x: number, y: number, z: number, from: number): void {
    s.lit.box({ x: x - 0.02, y, z: z - 0.02 }, { x: x + 0.02, y: from, z: z + 0.02 }, BLACK);
    for (let k = 0; k < 6; k++) {
      const g = (k / 6) * Math.PI * 2, r = k % 2 ? 1.05 : 0.7, h = k % 2 ? 0 : 0.7, [cx, cz] = [x + Math.cos(g) * r, z + Math.sin(g) * r];
      s.lit.box({ x: Math.min(x, cx), y: y + h + 0.2, z: Math.min(z, cz) }, { x: Math.max(x, cx) + 0.03, y: y + h + 0.23, z: Math.max(z, cz) + 0.03 }, BLACK);
      globe(cx, y + h, cz, 0.2);
    }
  }
  function globe(x: number, y: number, z: number, r: number): void {
    const p = (i: number, j: number) => { const a = (i / 8) * Math.PI * 2, b = (j / 4) * Math.PI - Math.PI / 2; return v(x + Math.cos(a) * Math.cos(b) * r, y + Math.sin(b) * r, z + Math.sin(a) * Math.cos(b) * r); };
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) s.unlit.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), rgb(0xfff6e4));
  }

  // Lines of light in the timber where there is no court.
  for (const r of ROOMS) for (let z = r.z0 + 2.2; z < r.z1 - 1; z += 4.4) for (let x = r.x0 + 2; x < r.x1 - 3; x += 6) {
    if ([...COURTS].some((c) => x + 2.6 > c.x0 - 0.5 && x < c.x1 + 0.5 && z > c.z0 - 0.4 && z < c.z1 + 0.4) || RIBS.some((q) => Math.abs(q - x - 1.3) < 1.9)) continue;
    s.unlit.box({ x, y: top - 0.05, z: z - 0.05 }, { x: x + 2.6, y: top - 0.01, z: z + 0.05 }, GLOW, ['py']);
    s.light(x + 1.3, top - 1.2, z, LAMP.warm, 0.62, 9);
  }
  yield;

  // Round the wells: glass to lean on, and a rail; open where the escalators come up.
  const panes = new MeshBuilder(false);
  for (const w of wells) for (const [x0, z0, x1, z1] of [[w.x0, w.z0, w.x1, w.z0], [w.x0, w.z1, w.x1, w.z1], [w.x0, w.z0, w.x0, w.z1]]) {
    face(panes, v(x0, G, z0), v(x1, G, z1), v(x1, G + 1.1, z1), v(x0, G + 1.1, z0), v(z0 === z1 ? 0 : 1, 0, z0 === z1 ? 1 : 0), rgb(0xffffff), 50);
    s.lit.box({ x: x0 - 0.05, y: G + 1.08, z: z0 - 0.05 }, { x: x1 + 0.05, y: G + 1.16, z: z1 + 0.05 }, BLACK);
    s.lit.box({ x: x0 - 0.06, y: G, z: z0 - 0.06 }, { x: x1 + 0.06, y: G + 0.12, z: z1 + 0.06 }, BLACK);
    box(x0 - 0.05, G, z0 - 0.05, x1 + 0.05, G + 1.4, z1 + 0.05);
  }

  // The ways out: a round window over a row of glass doors, the evening blue beyond them.
  const signs = new Signs(16), art = s.artLayer(signs.texture, true);
  for (const d of HALL_DOORS) {
    const wide = d.id === 'east' ? 8.6 : 4.4, high = d.id === 'east' ? 7.4 : 5.6, K = 18;
    const p = (u: number, y: number, off: number) => v(d.x - d.nx * off + (d.nx ? 0 : u), G + y, d.z - d.nz * off + (d.nx ? u : 0));
    const rim = (k: number, q: number) => { const g = (k / K) * Math.PI; return [-Math.cos(g) * (wide + q), Math.sin(g) * (high + q)] as const; };
    for (let k = 0; k < K; k++) {
      const [u0, y0] = rim(k, 0), [u1, y1] = rim(k + 1, 0), [a0, b0] = rim(k, 0.55), [a1, b1] = rim(k + 1, 0.55);
      s.unlit.quad(p(u0, 0, 0.05), p(u1, 0, 0.05), p(u1, y1, 0.05), p(u0, y0, 0.05), sky);
      face(s.lit, p(u0, y0, 0.3), p(u1, y1, 0.3), p(a1, b1, 0.3), p(a0, b0, 0.3), v(-d.nx, 0, -d.nz), PALE, 3);
      face(s.lit, p(u0, y0, 0.05), p(u1, y1, 0.05), p(u1, y1, 0.3), p(u0, y0, 0.3), v(0, -1, 0), scale(PALE, 0.8), 3);
    }
    const bar = (u0: number, y0: number, u1: number, y1: number) => { const [a, b] = [p(u0, y0, 0.06), p(u1, y1, 0.16)]; s.lit.box({ x: Math.min(a.x, b.x), y: a.y, z: Math.min(a.z, b.z) }, { x: Math.max(a.x, b.x), y: b.y, z: Math.max(a.z, b.z) }, BLACK); };
    for (let u = -wide + 1.45; u < wide - 0.8; u += 1.45) bar(u - 0.04, 0, u + 0.04, high * Math.sqrt(Math.max(0, 1 - (u / wide) ** 2)));
    bar(-wide * 0.93, 2.6, wide * 0.93, 2.75);
    signs.put(art, p(0, 3.15, 0.6), v(-d.nx, 0, -d.nz), 4.4, 0.55, signs.row(`Utgång  ${d.way}`, 'yellow'));
    s.lit.box({ x: p(-0.02, 0, 0.6).x - 0.02, y: G + 3.4, z: p(-0.02, 0, 0.6).z - 0.02 }, { x: p(0, 0, 0.6).x + 0.02, y: Math.min(top, G + HIGH), z: p(0, 0, 0.6).z + 0.02 }, BLACK);
    s.light(p(0, 0, 2).x, G + 4, p(0, 0, 2).z, dark ? rgb(0x9fb4d8) : rgb(0xeef3ff), dark ? 0.35 : 1.1, 10);
  }
  yield;

  // Shops along the sides, each with its name lit over a window: made up.
  const shops: Array<[number, number, number, 1 | -1, string, RGB]> = [
    [20, 6, 8.5, -1, 'KAFÉ LOKSTALLET', rgb(0xe8b06a)], [31, 6, 7.5, -1, 'BAGERIET', rgb(0xf2cf94)], [40.4, 6, 5.6, -1, 'BLOMMOR', rgb(0xd7c08c)],
    [20, -14, 10, 1, 'LIVS', rgb(0xf0e3c0)], [36.4, -14, 9, 1, 'TIDNINGAR & BÖCKER', rgb(0xe9c78c)], [63.6, 14, 8, -1, 'APOTEK', rgb(0xe4ecd6)], [76, 14, 7, -1, 'CYKLAR', rgb(0xd8c69c)],
    [63.6, -19, 9.4, 1, 'STATIONSBAREN', rgb(0xe0a25c)], [76, -19, 7, 1, 'BILJETTER', rgb(0xf4e7c4)],
  ];
  for (const [x, z, w, n, name, tone] of shops) {
    const q = (u: number, y: number, off: number) => v(x + u, G + y, z + n * off);
    s.unlit.quad(q(0, 0.35, 0.03), q(w, 0.35, 0.03), q(w, 3.5, 0.03), q(0, 3.5, 0.03), scale(tone, 0.72));
    // What stands behind the glass, dark against the light: shelves and what is on them.
    for (let u = 0.5, k = 0; u < w - 0.9; u += 1.25, k++) for (const y of [0.5, 1.25, 2]) for (let i = 0; i < 3; i++) {
      const h = 0.22 + ((k * 5 + i * 3 + Math.round(y * 4)) % 5) * 0.08;
      s.unlit.quad(q(u + i * 0.32, y, 0.05), q(u + i * 0.32 + 0.24, y, 0.05), q(u + i * 0.32 + 0.24, y + h, 0.05), q(u + i * 0.32, y + h, 0.05), scale([rgb(0x7a4b2c), rgb(0x9c6b3a), rgb(0x4f5a4a), rgb(0x8f3b2e), rgb(0xc79a55)][(k + i) % 5], 0.8));
    }
    const slab = (u0: number, y0: number, u1: number, y1: number, d: number, c: RGB) => s.lit.box({ x: x + u0, y: G + y0, z: Math.min(z, z + n * d) }, { x: x + u1, y: G + y1, z: Math.max(z, z + n * d) }, c);
    slab(-0.25, 0, 0, 4.4, 0.3, DEEP);
    slab(w, 0, w + 0.25, 4.4, 0.3, DEEP);
    slab(0, 0, w, 0.35, 0.2, DEEP);
    slab(0, 3.5, w, 4.4, 0.3, rgb(0x2a2522));
    for (let u = w / 4; u < w - 0.1; u += w / 4) slab(u - 0.03, 0.35, u + 0.03, 3.5, 0.12, BLACK);
    const board = picture(Math.min(w - 0.6, 5.2), 0.62, [768, 92], (ctx) => {
      ctx.fillStyle = '#2a2522';
      ctx.fillRect(0, 0, 768, 92);
      ctx.fillStyle = '#ffe9c2';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      fitText(ctx, name, 730, 700, 60, FONT);
      ctx.fillText(name, 384, 48);
    });
    board.position.copy(q(w / 2, 3.95, 0.32));
    if (n < 0) board.rotation.y = Math.PI;
    s.extras.add(board);
    s.light(x + w / 2, G + 2.6, z + n * 1.4, LAMP.shop, 0.9, 7);
  }
  yield;

  // Trees in pots and benches of oak down the nave, tables before the café.
  for (const [x, z] of [[30, -11.5], [33, 3], [44, -12], [59.5, 3.4], [59.5, -11.6], [70, 8], [72, -15.6]] as const) {
    s.lit.box({ x: x - 0.45, y: G, z: z - 0.45 }, { x: x + 0.45, y: G + 0.8, z: z + 0.45 }, rgb(0xb7a894), ['ny']);
    s.lit.box({ x: x - 0.05, y: G + 0.8, z: z - 0.05 }, { x: x + 0.05, y: G + 2.1, z: z + 0.05 }, rgb(0x5a4432));
    for (let k = 0; k < 26; k++) {
      const g = k * 2.4, r = 0.25 + (k % 5) * 0.16, y = G + 1.7 + (k % 7) * 0.24, c = v(x + Math.cos(g) * r, y, z + Math.sin(g) * r);
      const u = v(Math.cos(g + 0.6), 0.5, Math.sin(g + 0.6)).multiplyScalar(0.3), w = v(-Math.sin(g), 0.15, Math.cos(g)).multiplyScalar(0.16);
      s.lit.tri(c.clone().sub(w), c.clone().add(w), c.clone().add(u), scale(rgb(0x3f6a3c), 0.75 + (k % 4) * 0.14));
    }
    box(x - 0.45, G, z - 0.45, x + 0.45, G + 1.6, z + 0.45);
  }
  for (const [x, z] of [[42, -4], [50, -4], [62, -4], [73, -4]] as const) {
    s.lit.box({ x: x - 1.7, y: G + 0.16, z: z - 0.3 }, { x: x + 1.7, y: G + 0.46, z: z + 0.3 }, rgb(0xc99a63));
    s.lit.box({ x: x - 1.4, y: G, z: z - 0.2 }, { x: x + 1.4, y: G + 0.16, z: z + 0.2 }, BLACK);
    s.lit.box({ x: x - 0.4, y: G + 0.46, z: z - 0.05 }, { x: x + 0.4, y: G + 0.95, z: z + 0.05 }, rgb(0xb98a55));
    box(x - 1.7, G, z - 0.3, x + 1.7, G + 0.5, z + 0.3);
  }
  for (const [x, z] of [[21.5, 3.4], [24.4, 4], [27.4, 3.4]] as const) {
    s.lit.box({ x: x - 0.4, y: G + 0.7, z: z - 0.4 }, { x: x + 0.4, y: G + 0.75, z: z + 0.4 }, rgb(0xd8b98a));
    s.lit.box({ x: x - 0.04, y: G, z: z - 0.04 }, { x: x + 0.04, y: G + 0.7, z: z + 0.04 }, BLACK);
    for (const e of [-0.8, 0.8]) s.lit.box({ x: x + e - 0.2, y: G + 0.4, z: z - 0.2 }, { x: x + e + 0.2, y: G + 0.46, z: z + 0.2 }, DEEP);
    box(x - 0.4, G, z - 0.4, x + 0.4, G + 0.8, z + 0.4);
  }

  // The departures and the clock on the arch before the escalators, and the way down.
  const hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const next = Array.from({ length: 48 }, (_, k) => { const [m, to, track] = TRAINS[k % 8]; return { at: Math.floor(clock / 60) * 60 + Math.floor(k / 8) * 60 + m, to, track }; }).filter((q) => q.at >= clock).slice(0, 7);
  for (const [x, turn] of [[66.5 - 0.56, -Math.PI / 2], [80.5 - 0.56, -Math.PI / 2]] as const) {
    const b = picture(4.6, 2.3, [1024, 512], (ctx) => {
      ctx.fillStyle = '#0d1a3c';
      ctx.fillRect(0, 0, 1024, 512);
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.font = `700 40px ${FONT}`;
      ctx.fillText('Avgående tåg  Departures', 28, 42);
      next.forEach((q, i) => {
        const y = 112 + i * 58;
        ctx.fillStyle = i % 2 ? '#0d1a3c' : '#16264f';
        ctx.fillRect(0, y - 29, 1024, 58);
        ctx.fillStyle = '#ffd84a';
        ctx.fillText(hm(q.at), 28, y);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(q.to, 220, y);
        ctx.fillText(q.track, 930, y);
      });
    });
    b.position.set(x, G + 5.2, NAVE.z + 5.6);
    b.rotation.y = turn;
    // The same on its back.
    const back = new Mesh(b.geometry, b.material);
    back.position.z = -0.16;
    back.rotation.y = Math.PI;
    b.add(back);
    s.extras.add(b);
    // Hung from the timber, a black case behind it.
    s.lit.box({ x: x + 0.02, y: G + 4, z: NAVE.z + 3.25 }, { x: x + 0.12, y: G + 6.4, z: NAVE.z + 7.95 }, BLACK);
    const face_ = picture(1.3, 1.3, [256, 256], (ctx) => {
      ctx.fillStyle = '#3a3028';
      ctx.fillRect(0, 0, 256, 256);
      ctx.translate(128, 128);
      ctx.fillStyle = '#f7f3ea';
      ctx.beginPath();
      ctx.arc(0, 0, 124, 0, 7);
      ctx.fill();
      ctx.strokeStyle = '#1c1c1e';
      const hand = (turns: number, from: number, to: number, w: number) => { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(Math.sin(turns * 6.2832) * from, -Math.cos(turns * 6.2832) * from); ctx.lineTo(Math.sin(turns * 6.2832) * to, -Math.cos(turns * 6.2832) * to); ctx.stroke(); };
      for (let k = 0; k < 12; k++) hand(k / 12, 98, 116, k % 3 ? 5 : 10);
      hand((clock / 720) % 1, -12, 62, 12);
      hand((clock / 60) % 1, -16, 96, 8);
    });
    face_.position.set(x - 0.02, G + 6.9, NAVE.z);
    face_.rotation.y = turn;
    s.extras.add(face_);
  }
  wells.forEach((w, i) => signs.put(art, v(w.x0 - 0.02, G + 3, (w.z0 + w.z1) / 2), v(-1, 0, 0), 4.6, 0.58, signs.row(`↓  Spår ${i ? '23 och 24' : '21 och 22'}`, 'yellow'), true));
  wells.forEach((w) => { for (const z of [(w.z0 + w.z1) / 2 - 2, (w.z0 + w.z1) / 2 + 2]) s.lit.box({ x: w.x0 - 0.04, y: G + 3.28, z: z - 0.02 }, { x: w.x0, y: top, z: z + 0.02 }, BLACK); });
  signs.put(art, v(25.95, G + 5.9, NAVE.z), v(-1, 0, 0), 5.6, 0.7, signs.row('Tåg  Spår 21–24   Nils Ericson Terminalen', 'yellow'));
  const pane = new Mesh(panes.build(), glass());
  pane.renderOrder = 1;
  s.extras.add(pane);
  return s;
}
