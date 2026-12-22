// Göteborgs Stad's base map (Baskarta, CC0, flown and kept up to date by the city, https://goteborg.se/psidata): the
// edges of every roof with their height above the sea, the lamp posts and the spot heights on the ground. The archive is
// 700 MB of which a few layers are wanted, so only those are read out of it, over HTTP ranges, and kept in
// `node_modules/.cache/baskarta/`.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { toGame, type Pt } from '../src/game/city/geo';

const URL_ = 'https://opengeodata.goteborg.se/downloads/baskarta/baskarta_shp_v2.zip';
const CACHE = 'node_modules/.cache/baskarta';
export const BASKARTA = 'Roof heights and lamp posts from Baskarta, Göteborgs Stad, CC0: https://goteborg.se/psidata';

async function range(from: number, to: number): Promise<Buffer> {
  for (let tries = 0; ; tries++) {
    const r = await fetch(URL_, { headers: { Range: `bytes=${from}-${to}` } }).catch(() => null);
    if (r?.status === 206) return Buffer.from(await r.arrayBuffer());
    if (tries >= 3) throw new Error(`Baskarta: ${r?.status ?? 'no answer'}`);
    await new Promise((done) => setTimeout(done, 3000 * (tries + 1)));
  }
}

/** The named files of the archive, from the cache unless `--fresh`. */
async function files(names: string[]): Promise<Map<string, Buffer>> {
  mkdirSync(CACHE, { recursive: true });
  const out = new Map<string, Buffer>();
  const missing = names.filter((n) => process.argv.includes('--fresh') || !existsSync(`${CACHE}/${n}`));
  if (missing.length) {
    const size = Number((await fetch(URL_, { method: 'HEAD' })).headers.get('content-length'));
    const tail = await range(size - 65_557, size - 1);
    const end = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
    const [bytes, at] = [tail.readUInt32LE(end + 12), tail.readUInt32LE(end + 16)];
    const dir = await range(at, at + bytes - 1);
    const jobs: Array<Promise<void>> = [];
    for (let p = 0; p < dir.length;) {
      const [method, packed, n, x, c, from] = [dir.readUInt16LE(p + 10), dir.readUInt32LE(p + 20), dir.readUInt16LE(p + 28), dir.readUInt16LE(p + 30), dir.readUInt16LE(p + 32), dir.readUInt32LE(p + 42)];
      const name = dir.toString('utf8', p + 46, p + 46 + n);
      p += 46 + n + x + c;
      if (!missing.includes(name)) continue;
      jobs.push((async () => {
        const head = await range(from, from + 29);
        const start = from + 30 + head.readUInt16LE(26) + head.readUInt16LE(28);
        const raw = await range(start, start + packed - 1);
        writeFileSync(`${CACHE}/${name}`, method ? inflateRawSync(raw) : raw);
      })());
    }
    await Promise.all(jobs);
  }
  for (const n of names) out.set(n, readFileSync(`${CACHE}/${n}`));
  return out;
}

/** Latitude and longitude in SWEREF 99 12 00 (EPSG:3007): east and north in meters (Krüger's series). */
function sweref(lat: number, lon: number): [number, number] {
  const f = 1 / 298.257222101, e = Math.sqrt(f * (2 - f)), n = f / (2 - f);
  const [p, l] = [(lat * Math.PI) / 180, ((lon - 12) * Math.PI) / 180];
  const r = (6378137 / (1 + n)) * (1 + n ** 2 / 4 + n ** 4 / 64);
  const t = Math.sinh(Math.atanh(Math.sin(p)) - e * Math.atanh(e * Math.sin(p)));
  const [xi, eta] = [Math.atan2(t, Math.cos(l)), Math.atanh(Math.sin(l) / Math.hypot(1, t))];
  let [x, y] = [xi, eta];
  [n / 2 - (2 * n ** 2) / 3 + (5 * n ** 3) / 16, (13 * n ** 2) / 48 - (3 * n ** 3) / 5, (61 * n ** 3) / 240].forEach((b, i) => {
    const k = 2 * (i + 1);
    x += b * Math.sin(k * xi) * Math.cosh(k * eta);
    y += b * Math.cos(k * xi) * Math.sinh(k * eta);
  });
  return [150_000 + r * y, r * x];
}

/** From SWEREF 99 12 00 to the game's frame, within `reach` meters of a place: both are flat there to under a centimeter. */
function frame(lat: number, lon: number): { to(e: number, n: number): Pt; e: number; n: number } {
  const d = 0.004;
  const [o, a, b] = [sweref(lat, lon), sweref(lat + d, lon), sweref(lat, lon + d)];
  const [O, A, B] = [toGame(lat, lon), toGame(lat + d, lon), toGame(lat, lon + d)];
  const [e1, n1, e2, n2] = [a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1]];
  const det = e1 * n2 - e2 * n1;
  return {
    e: o[0], n: o[1],
    to(e, n) {
      const u = ((e - o[0]) * n2 - (n - o[1]) * e2) / det, v = (e1 * (n - o[1]) - n1 * (e - o[0])) / det;
      return [O[0] + u * (A[0] - O[0]) + v * (B[0] - O[0]), O[1] + u * (A[1] - O[1]) + v * (B[1] - O[1])];
    },
  };
}

/** An edge this much higher at one end than the other is not level, and this much of it by each end is at that end's height. */
const LEVEL = 1.2, END = 5;

/** `end`: only an end of a sloping edge, whose height may be the neighbour's or an attic's. */
export interface Edge { a: Pt; b: Pt; h: number; canopy: boolean; end?: boolean }
export interface CityMap {
  /** The roofs' edges, in the game's frame, with their height above the sea. */
  edges: Edge[];
  /**
   * Where the edges' heights hold. A level edge does all along; one drawn across a tall house and a low one slopes from the
   * one to the other, and only its ends were measured: a short piece at each. A short sloping one is a gable's, no eaves.
   */
  heights: Edge[];
  /** The street lamps' posts. */
  lamps: Pt[];
  /** The ground's height above the sea, near a point. */
  ground(at: Pt): number;
}

/** What the base map has within `reach` meters of a place. */
export async function baskarta(lat: number, lon: number, reach: number): Promise<CityMap> {
  const f = await files(['byggnad_l.shp', 'byggnad_l.dbf', 'anlaggningar_p.shp', 'anlaggningar_p.dbf', 'hojdpunkt.shp']);
  const at = frame(lat, lon);
  const box = [at.e - reach, at.n - reach, at.e + reach, at.n + reach];
  /** The attribute `typ` of each record. */
  const kinds = (d: Buffer) => {
    const [head, row] = [d.readUInt16LE(8), d.readUInt16LE(10)];
    let off = 1;
    for (let p = 32; d[p] !== 13; p += 32) {
      if (d.toString('latin1', p, p + 11).replace(/\0.*/s, '') === 'typ') return (i: number) => d.toString('utf8', head + i * row + off, head + i * row + off + d[p + 16]).trim();
      off += d[p + 16];
    }
    throw new Error('Baskarta: no typ');
  };
  const edges: Edge[] = [], heights: Edge[] = [];
  const lines = f.get('byggnad_l.shp')!, lineKind = kinds(f.get('byggnad_l.dbf')!);
  for (let p = 100, i = 0; p < lines.length; p += 8 + lines.readInt32BE(p + 4) * 2, i++) {
    const q = p + 12;
    if (lines.readInt32LE(p + 8) !== 13) continue;
    if (lines.readDoubleLE(q) > box[2] || lines.readDoubleLE(q + 8) > box[3] || lines.readDoubleLE(q + 16) < box[0] || lines.readDoubleLE(q + 24) < box[1]) continue;
    const typ = lineKind(i);
    if (typ !== 'Takkonturer' && typ !== 'Skärmtak') continue;
    const [parts, n] = [lines.readInt32LE(q + 32), lines.readInt32LE(q + 36)];
    const xy = q + 40 + 4 * parts, z = xy + 16 * n + 16;
    const starts = new Set(Array.from({ length: parts }, (_, k) => lines.readInt32LE(q + 40 + 4 * k)));
    const pt = (k: number) => at.to(lines.readDoubleLE(xy + 16 * k), lines.readDoubleLE(xy + 16 * k + 8));
    for (let k = 1; k < n; k++) if (!starts.has(k)) edges.push({ a: pt(k - 1), b: pt(k), h: (lines.readDoubleLE(z + 8 * k - 8) + lines.readDoubleLE(z + 8 * k)) / 2, canopy: typ === 'Skärmtak' });
    for (let k = 1; k < n; k++) if (!starts.has(k)) {
      const [a, b, ha, hb] = [pt(k - 1), pt(k), lines.readDoubleLE(z + 8 * k - 8), lines.readDoubleLE(z + 8 * k)], canopy = typ === 'Skärmtak';
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), along = (d: number): Pt => [a[0] + ((b[0] - a[0]) * d) / len, a[1] + ((b[1] - a[1]) * d) / len];
      if (Math.abs(ha - hb) <= LEVEL) heights.push({ a, b, h: (ha + hb) / 2, canopy });
      else if (len >= 2 * END) heights.push({ a, b: along(END), h: ha, canopy, end: true }, { a: along(len - END), b, h: hb, canopy, end: true });
    }
  }
  const points = (d: Buffer, take: (i: number, p: Pt, z: number) => void) => {
    for (let p = 100, i = 0; p < d.length; p += 8 + d.readInt32BE(p + 4) * 2, i++) {
      if (d.readInt32LE(p + 8) !== 11) continue;
      const [e, n] = [d.readDoubleLE(p + 12), d.readDoubleLE(p + 20)];
      if (e > box[0] && e < box[2] && n > box[1] && n < box[3]) take(i, at.to(e, n), d.readDoubleLE(p + 28));
    }
  };
  const lamps: Pt[] = [], ground: Array<[number, number, number]> = [];
  const postKind = kinds(f.get('anlaggningar_p.dbf')!);
  points(f.get('anlaggningar_p.shp')!, (i, p) => { if (postKind(i) === 'Belysningsstolpe') lamps.push(p); });
  points(f.get('hojdpunkt.shp')!, (_, [x, z], h) => { ground.push([x, z, h]); });
  return {
    edges, heights, lamps,
    ground([x, z]) {
      const near = ground.map(([hx, hz, h]) => [Math.hypot(hx - x, hz - z), h]).sort((a, b) => a[0] - b[0]).slice(0, 7).map((v) => v[1]).sort((a, b) => a - b);
      return near[3];
    },
  };
}
