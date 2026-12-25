// The city's ground as whoever walks it knows it (`walk.json`, made by `scripts/gbg-walk.ts`): a map in squares of a
// meter, where there is room to stand, where the trams run and where the cars drive, and the way from one place to
// another over it. Pure: no three.js.

import type { Pt } from '../geo';

export interface WalkFile { x0: number; z0: number; w: number; h: number; runs: string; points: number[]; drive: number[] }

/** What a square meter is: a house or water, open ground, the trams' tracks, a road. */
export const SHUT = 0, OPEN = 1, TRACK = 2, ROAD = 3;

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Runs along z, two characters each: how many, and of what. */
function unroll(runs: string, out: Uint8Array): void {
  for (let i = 0, c = 0; i < runs.length; i += 2) {
    const v = ABC.indexOf(runs[i]) * 64 + ABC.indexOf(runs[i + 1]);
    out.fill(v & 3, c, (c += v >> 2));
  }
}

/** A heap of cells by how far they are thought to lie from the goal. */
class Heap {
  private readonly cells: number[] = [];
  private readonly costs: number[] = [];
  get size(): number { return this.cells.length; }
  push(cell: number, cost: number): void {
    const { cells, costs } = this;
    let i = cells.length;
    cells.push(cell);
    costs.push(cost);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (costs[up] <= cost) break;
      cells[i] = cells[up]; costs[i] = costs[up];
      i = up;
    }
    cells[i] = cell; costs[i] = cost;
  }
  pop(): number {
    const { cells, costs } = this;
    const top = cells[0], cell = cells.pop()!, cost = costs.pop()!, n = cells.length;
    if (n) {
      let i = 0;
      for (;;) {
        let k = 2 * i + 1;
        if (k >= n) break;
        if (k + 1 < n && costs[k + 1] < costs[k]) k++;
        if (costs[k] >= cost) break;
        cells[i] = cells[k]; costs[i] = costs[k];
        i = k;
      }
      cells[i] = cell; costs[i] = cost;
    }
    return top;
  }
}

export class Ground {
  readonly kinds: Uint8Array;
  private readonly cost: Float32Array;
  private readonly from: Int32Array;
  private readonly seen: Uint16Array;
  /** How near a wall each cell lies, 0 beside it to 2. */
  private readonly room: Uint8Array;
  private round = 0;

  /** Where there is water beside it, if any was read (`water.json`). */
  private water: Uint8Array | null = null;

  /** `kinds` for ground made here and now, not read from the file. */
  constructor(readonly file: WalkFile, kinds?: Uint8Array) {
    const { w, h, runs } = file, n = w * h;
    this.kinds = kinds ?? new Uint8Array(n);
    if (!kinds) unroll(runs, this.kinds);
    this.room = new Uint8Array(n);
    for (let i = 2; i < w - 2; i++) for (let j = 2; j < h - 2; j++) {
      const k = i * h + j;
      if (!this.kinds[k]) continue;
      let room = 2;
      for (let a = -2; a <= 2 && room; a++) for (let b = -2; b <= 2; b++) {
        if (this.kinds[k + a * h + b]) continue;
        const near = Math.max(Math.abs(a), Math.abs(b)) - 1;
        if (near < room) room = near;
      }
      this.room[k] = room;
    }
    this.cost = new Float32Array(n);
    this.from = new Int32Array(n);
    this.seen = new Uint16Array(n);
  }

  flood(runs: string): void { unroll(runs, (this.water = new Uint8Array(this.kinds.length))); }
  wet(x: number, z: number): boolean { return this.water !== null && this.water[this.cell(x, z)] === 1; }

  cell(x: number, z: number): number {
    const i = Math.floor(x - this.file.x0), j = Math.floor(z - this.file.z0);
    return i < 0 || j < 0 || i >= this.file.w || j >= this.file.h ? -1 : i * this.file.h + j;
  }

  at(cell: number): Pt {
    return [this.file.x0 + Math.floor(cell / this.file.h) + 0.5, this.file.z0 + (cell % this.file.h) + 0.5];
  }

  kind(x: number, z: number): number {
    const c = this.cell(x, z);
    return c < 0 ? SHUT : this.kinds[c];
  }

  open(x: number, z: number): boolean { return this.kind(x, z) !== SHUT; }

  /** In between the houses, where the walls leave a gap that is no way anywhere: nothing open beside it either. */
  astray(x: number, z: number): boolean {
    if (this.cell(x, z) < 0) return false;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (this.cell(x + a, z + b) < 0 || this.open(x + a, z + b)) return false;
    return true;
  }

  /** The nearest place with nothing but open ground for `room` meters around: to stand something large on, off the tracks. */
  berth(x: number, z: number, room: number, reach: number): Pt | null {
    let best: Pt | null = null, off = reach;
    for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) {
      const d = Math.hypot(a, b);
      if (d >= off) continue;
      let free = true;
      for (let i = -room; i <= room && free; i++) for (let j = -room; j <= room; j++) if (Math.hypot(i, j) <= room && this.kind(x + a + i, z + b + j) !== OPEN) { free = false; break; }
      if (free) { off = d; best = [x + a, z + b]; }
    }
    return best;
  }

  /** The nearest cell with room to walk through, within `reach` meters; -1 for none. */
  nearest(x: number, z: number, reach = 12, kind?: number): number {
    for (let r = 0; r <= reach; r++) {
      let best = -1, far = Infinity;
      for (let a = -r; a <= r; a++) for (const b of Math.abs(a) === r ? Array.from({ length: 2 * r + 1 }, (_, i) => i - r) : [-r, r]) {
        const c = this.cell(x + a, z + b);
        if (c < 0 || !this.kinds[c] || (kind !== undefined && this.kinds[c] !== kind) || (r > 1 && !this.room[c])) continue;
        const d = a * a + b * b;
        if (d < far) { far = d; best = c; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  /** Whether one can walk straight from one place to the other, with a little room to the walls. */
  clear(ax: number, az: number, bx: number, bz: number): boolean {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.4);
    for (let i = 1; i < n; i++) {
      const c = this.cell(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n);
      if (c < 0 || !this.kinds[c] || !this.room[c]) return false;
    }
    return true;
  }

  /**
   * The way from one place to another, corner by corner, or null if there is none. `shy` keeps off the tracks and the
   * roads where it can, as someone who does not run for their life would.
   */
  path(ax: number, az: number, bx: number, bz: number, shy = 0): Pt[] | null {
    const start = this.nearest(ax, az), goal = this.nearest(bx, bz);
    if (start < 0 || goal < 0) return null;
    if (start === goal) return [[bx, bz]];
    if (++this.round === 65535) { this.seen.fill(0); this.round = 1; }
    const { h } = this.file, { kinds, cost, from, seen, round, room } = this;
    const gi = Math.floor(goal / h), gj = goal % h;
    const heap = new Heap();
    cost[start] = 0;
    from[start] = -1;
    seen[start] = round;
    heap.push(start, 0);
    const steps = [[-1, 1], [1, 1], [-h, 1], [h, 1], [-h - 1, 1.414], [-h + 1, 1.414], [h - 1, 1.414], [h + 1, 1.414]];
    while (heap.size) {
      const c = heap.pop();
      if (c === goal) break;
      const base = cost[c], j = c % h;
      for (const [d, len] of steps) {
        const n = c + d;
        if (n < 0 || n >= kinds.length || !kinds[n] || Math.abs((n % h) - j) > 1) continue;
        // Never between two corners that touch.
        if (len > 1 && (!kinds[c + (d > 0 ? h : -h)] || !kinds[c + d - (d > 0 ? h : -h)])) continue;
        const k = kinds[n];
        // Rounded as it is kept, or the same way found twice would seem a little shorter for ever.
        const g = Math.fround(base + len * (1 + (2 - room[n]) * 0.6 + (k === TRACK ? shy * 1.5 : k === ROAD ? shy : 0)));
        if (seen[n] === round && g >= cost[n]) continue;
        seen[n] = round;
        cost[n] = g;
        from[n] = c;
        const di = Math.abs(Math.floor(n / h) - gi), dj = Math.abs((n % h) - gj);
        heap.push(n, g + Math.max(di, dj) + 0.414 * Math.min(di, dj));
      }
    }
    if (seen[goal] !== round) return null;
    const cells: Pt[] = [];
    for (let c = goal; c >= 0; c = from[c]) cells.push(this.at(c));
    cells.reverse();
    // Straight wherever it can be: only the corners are kept.
    const out: Pt[] = [];
    let i = 0;
    while (i < cells.length - 1) {
      let k = Math.min(cells.length - 1, i + 40);
      while (k > i + 1 && !(this.clear(...cells[i], ...cells[k]) && (!shy || this.quiet(cells[i], cells[k])))) k = k > i + 8 ? k - 4 : k - 1;
      out.push(cells[k]);
      i = k;
    }
    return out;
  }

  /** No more tracks or road on the straight line than one crosses by going over. */
  private quiet(a: Pt, b: Pt): boolean {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
    let on = 0;
    for (let i = 0; i <= n; i++) if (this.kind(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n) > OPEN) on++;
    return on < 3 || on < n * 0.35;
  }

  /** An open place between `near` and `far` meters off, chosen by `random` (0 to 1); null if none was found. */
  somewhere(x: number, z: number, near: number, far: number, random: () => number, kind = OPEN): Pt | null {
    for (let t = 0; t < 40; t++) {
      const a = random() * Math.PI * 2, r = near + random() * (far - near);
      const c = this.cell(x + Math.cos(a) * r, z + Math.sin(a) * r);
      if (c >= 0 && this.kinds[c] === kind && this.room[c] === 2) return this.at(c);
    }
    return null;
  }
}
