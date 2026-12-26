// The cars of the hunt, as numbers: they follow the city's roads (the lines in `walk.json`) on the right, slow for
// bends, stop for whoever stands before them and for each other, and never drive out before a tram. Round and round for
// ever: only the roads that lead on are used, and at a road's end they turn back. Pure: no three.js.

import { inFootprint, type Footprint } from '../aside';
import type { Pt } from '../geo';
import { segmentDistance } from '../trackIndex';
import { SHUT, TRACK, type Ground } from './nav';
import { Wear } from './wear';

/** Half a car's length and width, and how far apart its axles stand from the middle. */
export const CAR = { hl: 2.15, hw: 0.9, axle: 1.35 } as const;
const TOP = 8.4, PULL = 2.2, BRAKE = 5.5;
/** A road at least this wide has two ways; a narrower one goes the way it was drawn. */
const TWO_WAY = 5.4, PAIR = 8.8;
/** Seconds ahead a tram's way is kept free, and meters free beyond the tracks before anyone drives onto them. */
const TRAM = 3.2, BEYOND = 5.6;
/** So long someone stands in the way before the driver sees them: 0.55 s, and longer in the dark. */
const NOTICE = 0.55;

/** How long each stretch of a tram's way ahead is. */
export const STRETCH = 3;
type Tram = World['trams'][number];
/** Whether a tram may pass over a place within `ahead` meters: along the way it really goes, or straight on if that is not told. */
function comes(t: Tram, f: Footprint, x: number, z: number, margin: number, ahead: number): boolean {
  if (inFootprint(f, x, z, margin)) return true;
  if (t.way) return f === t.sections[0] && t.way.some((g, i) => i * STRETCH < ahead && inFootprint(g, x, z, margin));
  const by = t.speed < 0 ? -1 : 1;
  return inFootprint({ ...f, dx: f.dx * by, dz: f.dz * by }, x, z, margin, ahead);
}

interface Lane { a: number; b: number; from: Pt; to: Pt; length: number; next: number[] }

/** The states of a graph that lie in a ring worth driving (`enough` says which): each can be reached from all others in it. */
function rings(next: number[][], enough: (ring: number[]) => boolean): Set<number> {
  const n = next.length, back: number[][] = Array.from({ length: n }, () => []);
  next.forEach((list, i) => list.forEach((j) => back[j].push(i)));
  const order: number[] = [], seen = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    seen[s] = 1;
    const stack: Array<[number, number]> = [[s, 0]];
    while (stack.length) {
      const top = stack[stack.length - 1], j = next[top[0]][top[1]++];
      if (j === undefined) { order.push(top[0]); stack.pop(); } else if (!seen[j]) { seen[j] = 1; stack.push([j, 0]); }
    }
  }
  const kept = new Set<number>();
  seen.fill(0);
  for (const s of order.reverse()) {
    if (seen[s]) continue;
    seen[s] = 1;
    const ring = [s];
    for (let i = 0; i < ring.length; i++) for (const j of back[ring[i]]) if (!seen[j]) { seen[j] = 1; ring.push(j); }
    if (enough(ring)) for (const i of ring) kept.add(i);
  }
  return kept;
}

export class Streets {
  readonly lanes: Lane[] = [];
  /** Where three roads or more meet: one car at a time. */
  readonly meets: Uint8Array;
  readonly node: (n: number) => Pt;

  constructor(readonly ground: Ground) {
    const { points, drive } = ground.file;
    const node = (this.node = (n: number): Pt => [points[n * 2] / 10, points[n * 2 + 1] / 10]);
    const all: Lane[] = [];
    // Meters of a lane that follow the rails: a crossing has track under it too, but not far before and behind.
    const along = (from: Pt, to: Pt, dx: number, dz: number): number => {
      let n = 0;
      for (let s = 0; s < Math.hypot(to[0] - from[0], to[1] - from[1]); s++) if ([-10, -5, 0, 5, 10].every((k) => ground.kind(from[0] + dx * (s + k), from[1] + dz * (s + k)) === TRACK)) n++;
      return n;
    };
    const add = (a: number, b: number, side: number): void => {
      const [ax, az] = node(a), [bx, bz] = node(b), length = Math.hypot(bx - ax, bz - az);
      if (length < 0.5) return;
      const dx = (bx - ax) / length, dz = (bz - az) / length, inset = Math.min(2.4, length * 0.35);
      const from: Pt = [ax + dx * inset - dz * side, az + dz * inset + dx * side], to: Pt = [bx - dx * inset - dz * side, bz - dz * inset + dx * side];
      // Nearer the middle where the walls stand close.
      const tight = [from, to].some(([x, z]) => !ground.open(x, z));
      if (tight && side > 0.7) { add(a, b, 0.6); return; }
      // Beside the rails, not along them: where the lane would lie on them, as little to the side as clears them.
      if (along(from, to, dx, dz) > 2) {
        const out = [side - 0.6, side - 1.2, -0.6, -1.8, -3].find((more) => {
          const [p, q] = [from, to].map(([x, z]): Pt => [x - dz * (more - side), z + dx * (more - side)]);
          return ground.open(...p) && ground.open(...q) && along(p, q, dx, dz) <= 1;
        });
        if (out === undefined) return;
        for (const p of [from, to]) { p[0] -= dz * (out - side); p[1] += dx * (out - side); }
      }
      all.push({ a, b, length, next: [], from, to });
    };
    for (let i = 0; i < drive.length; i += 3) {
      const a = drive[i], b = drive[i + 1], w = drive[i + 2] / 10, [ax, az] = node(a), [bx, bz] = node(b);
      // Not where the trams run along the road.
      let on = 0;
      const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az)));
      for (let k = 0; k <= n; k++) if (ground.kind(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n) === TRACK) on++;
      if (on > 16 && on > n * 0.5) continue;
      // The broad ones are pairs, a carriageway each way, drawn the way they go.
      if (w >= PAIR) { add(a, b, 0.6); continue; }
      const two = w >= TWO_WAY, side = two ? Math.min(1.75, w / 4) : 0;
      add(a, b, side);
      if (two) add(b, a, side);
    }
    const out = new Map<number, number[]>();
    all.forEach((l, i) => out.set(l.a, [...(out.get(l.a) ?? []), i]));
    all.forEach((l) => {
      const [px, pz] = node(l.a), [qx, qz] = node(l.b);
      l.next = (out.get(l.b) ?? []).filter((j) => {
        if (all[j].b === l.a) return false;
        const [rx, rz] = node(all[j].b);
        return ((qx - px) * (rx - qx) + (qz - pz) * (rz - qz)) / (l.length * all[j].length) > -0.75;
      });
    });
    // Where a road ends one turns back, on it or on the one beside it.
    const dir = (l: Lane): Pt => [(l.to[0] - l.from[0]) / Math.hypot(l.to[0] - l.from[0], l.to[1] - l.from[1]), (l.to[1] - l.from[1]) / Math.hypot(l.to[0] - l.from[0], l.to[1] - l.from[1])];
    const before = (l: Lane): Lane | null => {
      const from = all.filter((o) => o.b === l.a && o.a !== l.b);
      return from.length === 1 && from[0].next.length === 1 ? from[0] : null;
    };
    for (const end of all.filter((o) => !o.next.length)) {
      // Never among the rails: sooner, then.
      let l: Lane | null = end;
      for (let k = 0; l && k < 12 && ground.kind(...l.to) === TRACK; k++) l = before(l);
      if (!l || ground.kind(...l.to) === TRACK) continue;
      const last = l;
      const [dx, dz] = dir(l);
      let best = -1, near = 34;
      all.forEach((o, j) => {
        const d = Math.hypot(o.from[0] - last.to[0], o.from[1] - last.to[1]), [ex, ez] = dir(o);
        if (ground.kind(...o.from) === TRACK || d >= near || d < 0.1 || dx * ex + dz * ez > -0.5) return;
        // Over a refuge, but not over water or through a house.
        let shut = 0;
        for (let m = 0; m <= d; m++) {
          shut = ground.open(last.to[0] + ((o.from[0] - last.to[0]) * m) / d, last.to[1] + ((o.from[1] - last.to[1]) * m) / d) ? 0 : shut + 1;
          if (shut > 3) return;
        }
        near = d;
        best = j;
      });
      if (best < 0) continue;
      // Turned where the way back begins, not at the very end and then back past everyone who waits behind.
      const back = all[best].from, off = (o: Lane) => Math.hypot(back[0] - o.to[0], back[1] - o.to[1]);
      let at = last;
      for (let k = 0; k < 8; k++) {
        const sooner = before(at);
        if (!sooner || ground.kind(...sooner.to) === TRACK || off(sooner) >= off(at)) break;
        at = sooner;
      }
      at.next = [best];
    }
    // And where one begins that nobody can come from, since the map ends there, some turn into it from the street beside
    // it: or a whole street with nothing wrong with it, as the one before the station, would lie empty.
    const fed = new Set(all.flatMap((l) => l.next));
    all.forEach((_, first) => {
      if (fed.has(first)) return;
      // Clear of the rails, further along if need be.
      let j = first;
      for (let k = 0; k < 6 && ground.kind(...all[j].from) === TRACK && all[j].next.length === 1; k++) j = all[j].next[0];
      const o = all[j], [ex, ez] = dir(o);
      if (ground.kind(...o.from) === TRACK) return;
      // Out of a roundabout, where the bend is sharper than others are let round.
      const round = all.filter((l) => l.b === all[first].a && l.a !== all[first].b).sort((p, q) => { const [px, pz] = dir(p), [qx, qz] = dir(q), [fx, fz] = dir(all[first]); return qx * fx + qz * fz - px * fx - pz * fz; });
      if (round.length) { round[0].next.push(first); return; }
      let best: Lane | null = null, near = 24;
      for (const l of all) {
        const d = Math.hypot(o.from[0] - l.to[0], o.from[1] - l.to[1]), [dx, dz] = dir(l);
        if (d >= near || d < 4 || !l.next.length || l.next.length > 1 || dx * ex + dz * ez > -0.5 || ground.kind(...l.to) === TRACK) continue;
        let free = true;
        for (let m = 0; m <= d && free; m++) free = ground.open(l.to[0] + ((o.from[0] - l.to[0]) * m) / d, l.to[1] + ((o.from[1] - l.to[1]) * m) / d);
        if (free) { near = d; best = l; }
      }
      best?.next.push(j);
    });
    const ring = [...rings(all.map((l) => l.next), (r) => r.reduce((n, i) => n + all[i].length, 0) > 220)].sort((a, b) => a - b), place = new Map(ring.map((i, k) => [i, k]));
    this.lanes = ring.map((i) => ({ ...all[i], next: all[i].next.filter((j) => place.has(j)).map((j) => place.get(j)!) }));
    const meet = new Map<number, Set<number>>();
    for (const { a, b } of this.lanes) for (const [p, q] of [[a, b], [b, a]]) meet.set(p, (meet.get(p) ?? new Set()).add(q));
    this.meets = new Uint8Array(points.length / 2);
    for (const [n, s] of meet) if (s.size > 2) this.meets[n] = 1;
  }
}

/** Someone on foot who may be run over, and how well a driver sees them (0 to 1). */
export interface Soul { x: number; z: number; seen: number }

export class Car {
  x = 0; z = 0;
  /** The way it points: along (sin, cos). */
  yaw = 0;
  speed = 0;
  /** Seconds it has stood waiting. */
  still = 0;
  /** Left by its driver: it stays where it is. */
  parked = false;
  /** Stood at the kerb when one came. */
  kerb = false;
  braking = false;
  readonly foot: Footprint = { x: 0, z: 0, dx: 0, dz: 1, hl: CAR.hl, hw: CAR.hw };
  /** The way ahead, point by point, and how far along each lies; where junctions lie on it. */
  path: Pt[] = [];
  at: number[] = [];
  s = 0;
  lane = 0;
  meets: Array<{ node: number; s: number }> = [];
  notice = 0;
  readonly wear = new Wear();
  /** Seconds left of pushing past another. */
  past = 0;
  /** How far beside its lane it drives, to get round someone who will not move, and which way it is on its way. */
  aside = 0;
  round = 0;
  /** Seconds since someone last stood in the way. */
  clear = 0;

  constructor(readonly id: number, readonly look: number) {}

  point(s: number, out: Pt = [0, 0]): Pt {
    const { path, at } = this;
    let i = 1;
    while (i < at.length - 1 && at[i] < s) i++;
    const k = Math.max(0, Math.min(1, (s - at[i - 1]) / Math.max(0.001, at[i] - at[i - 1])));
    out[0] = path[i - 1][0] + (path[i][0] - path[i - 1][0]) * k;
    out[1] = path[i - 1][1] + (path[i][1] - path[i - 1][1]) * k;
    if (this.aside) {
      const dx = path[i][0] - path[i - 1][0], dz = path[i][1] - path[i - 1][1], d = Math.hypot(dx, dz) || 1;
      out[0] -= (dz / d) * this.aside;
      out[1] += (dx / d) * this.aside;
    }
    return out;
  }

  /** Puts the body where the path has its axles. */
  settle(): void {
    const [fx, fz] = this.point(this.s + CAR.axle), [bx, bz] = this.point(this.s - CAR.axle);
    this.x = (fx + bx) / 2;
    this.z = (fz + bz) / 2;
    if (Math.hypot(fx - bx, fz - bz) > 0.2) this.yaw = Math.atan2(fx - bx, fz - bz);
    this.stamp();
  }
  stamp(): void { Object.assign(this.foot, { x: this.x, z: this.z, dx: Math.sin(this.yaw), dz: Math.cos(this.yaw) }); }
}

export interface World {
  /** The player: cars are only kept round about. */
  x: number; z: number;
  souls: Soul[];
  /** `way`: where its front goes next, in stretches of `STRETCH` meters, the nearest first. */
  trams: Array<{ sections: Footprint[]; speed: number; way?: Footprint[] }>;
  /** Whether a place is in the player's sight, so that nothing appears or vanishes there. */
  visible(x: number, z: number): boolean;
}

export class Traffic {
  readonly cars: Car[] = [];
  private readonly claims = new Map<number, Car>();
  private made = 0;
  private wait = 0;

  constructor(readonly streets: Streets, public most: number, private readonly random: () => number = Math.random) {}

  private grow(car: Car): void {
    const { lanes, meets } = this.streets;
    while (car.at[car.at.length - 1] < car.s + 40) {
      const { next } = lanes[car.lane];
      // Straight on more often than not.
      const pick = next[Math.floor(this.random() * next.length)];
      const last = car.path.length - 1, [x, z] = car.path[last], lane = lanes[pick];
      const s = car.at[last] + Math.hypot(lane.from[0] - x, lane.from[1] - z);
      if (meets[lane.a]) car.meets.push({ node: lane.a, s: (car.at[last] + s) / 2 });
      car.path.push(lane.from, lane.to);
      car.at.push(s, s + Math.hypot(lane.to[0] - lane.from[0], lane.to[1] - lane.from[1]));
      car.lane = pick;
    }
    while (car.path.length > 3 && car.at[1] < car.s - 6) { car.path.shift(); car.at.shift(); }
    while (car.meets.length && car.meets[0].s < car.s - 6.5) this.release(car, car.meets.shift()!.node);
  }

  /** Whether someone else at the same junction has waited longer: it is their turn, then. */
  private before(car: Car, node: number): boolean {
    return this.cars.some((o) => o !== car && !o.parked && o.still > car.still + 1.5 && o.meets.some((m) => m.node === node && m.s - o.s > 3 && m.s - o.s < 9));
  }

  private release(car: Car, node: number): void { if (this.claims.get(node) === car) this.claims.delete(node); }

  /** Puts a car on a lane with room round it; false if there was none to be found. */
  spawn(w: World, near = 45, far = 150): boolean {
    const { lanes } = this.streets, about: number[] = [];
    // Only the lanes that begin at the right distance, or most tries are thrown away; those that lead this way twice.
    lanes.forEach((l, i) => {
      const d = Math.hypot(l.from[0] - w.x, l.from[1] - w.z);
      if (d < near || d > far || l.length < 6) return;
      about.push(i);
      if (Math.hypot(l.to[0] - w.x, l.to[1] - w.z) < d - 3) about.push(i);
    });
    for (let t = 0; t < 30 && about.length; t++) {
      const i = about[Math.floor(this.random() * about.length)], lane = lanes[i];
      const [x, z] = lane.from, d = Math.hypot(x - w.x, z - w.z);
      if (this.cars.some((c) => Math.hypot(c.x - x, c.z - z) < 15) || (d < 110 && w.visible(x, z))) continue;
      if (w.trams.some((r) => r.sections.some((f) => Math.hypot(f.x - x, f.z - z) < 20))) continue;
      const car = new Car(this.made, Math.floor(this.random() * 1e6));
      this.made++;
      car.lane = i;
      car.path = [lane.from, lane.to];
      car.at = [0, Math.hypot(lane.to[0] - x, lane.to[1] - z)];
      car.s = CAR.axle;
      car.speed = 4;
      this.grow(car);
      car.settle();
      this.cars.push(car);
      return true;
    }
    return false;
  }

  /** How many stand parked along the pavements, beside those that drive. */
  kerbs = 0;
  private stood = 0;

  /** Leaves a car at the kerb beside a lane, clear of every lane, the rails and the walls; false if there was no such place. */
  park(w: World, near = 18, far = 120): boolean {
    const { lanes, ground } = this.streets, about = lanes.filter((l) => segmentDistance(w.x, w.z, l.from, l.to) < far);
    if (!about.length) return false;
    for (let t = 0; t < 24; t++) {
      const lane = about[Math.floor(this.random() * about.length)], [ax, az] = lane.from, dx = lane.to[0] - ax, dz = lane.to[1] - az, len = Math.hypot(dx, dz);
      if (len < 9) continue;
      const ux = dx / len, uz = dz / len, s = 4 + this.random() * (len - 8), off = 2.5 + this.random() * 1.6, x = ax + ux * s - uz * off, z = az + uz * s + ux * off;
      const at = (a: number, b: number): Pt => [x + ux * a - uz * b, z + uz * a + ux * b];
      if ([-2.6, -1.3, 0, 1.3, 2.6].some((a) => [-1.2, 0, 1.6].some((b) => { const k = ground.kind(...at(a, b)); return k === SHUT || k === TRACK; }))) continue;
      const d = Math.hypot(x - w.x, z - w.z);
      if (d < near || d > far) continue;
      // Out of everyone's way, on this street and the next.
      if (lanes.some((l) => [-2.2, 0, 2.2].some((a) => { const [px, pz] = at(a, 0); return segmentDistance(px, pz, l.from, l.to) < 2.15; }))) continue;
      if (this.cars.some((c) => Math.hypot(c.x - x, c.z - z) < 6.5) || w.visible(x, z)) continue;
      const car = new Car(this.made++, Math.floor(this.random() * 1e6));
      car.parked = car.kerb = true;
      car.x = x; car.z = z; car.yaw = Math.atan2(ux, uz);
      car.stamp();
      this.cars.push(car);
      return true;
    }
    return false;
  }

  remove(car: Car): void {
    for (const m of car.meets) this.release(car, m.node);
    const i = this.cars.indexOf(car);
    if (i >= 0) this.cars.splice(i, 1);
  }

  /** The driver is gone (thrown out, or has run off). */
  leave(car: Car): void {
    for (const m of car.meets) this.release(car, m.node);
    car.meets = [];
    car.parked = true;
    car.speed = 0;
  }

  update(dt: number, w: World): void {
    this.wait -= dt;
    const kerbs = this.cars.reduce((n, c) => n + (c.kerb ? 1 : 0), 0);
    if (this.cars.length - kerbs < this.most && this.wait <= 0) this.wait = this.spawn(w) ? 0.4 : 1.5;
    if ((this.stood -= dt) <= 0 && kerbs < this.kerbs) this.stood = this.park(w) ? 0.3 : 1;
    for (const car of [...this.cars]) {
      const d = Math.hypot(car.x - w.x, car.z - w.z);
      if (d > (car.kerb ? 150 : 215) || (car.still > 25 && d > 25 && !w.visible(car.x, car.z))) { this.remove(car); continue; }
      if (car.parked) { car.still = 0; continue; }
      this.drive(dt, car, w);
    }
  }

  private drive(dt: number, car: Car, w: World): void {
    const p: Pt = [0, 0], q: Pt = [0, 0], reach = 5 + car.speed * 1.1 + (car.speed * car.speed) / (2 * BRAKE);
    this.grow(car);
    let free = reach, met = false;
    // The bend ahead.
    car.point(car.s + 5, p);
    car.point(car.s + 9, q);
    const bend = Math.atan2(q[0] - p[0], q[1] - p[1]) - car.yaw, turn = Math.abs(Math.atan2(Math.sin(bend), Math.cos(bend)));
    let top = TOP * (1 - 0.68 * Math.min(1, turn / 1.1));
    // Pushing past, slowly, when two have waited for each other long enough.
    // Nose to nose neither has anything to wait for.
    const facing = car.still > 2.5 && this.cars.some((o) => o !== car && o.still > 1 && Math.cos(o.yaw - car.yaw) < -0.4 && Math.hypot(o.x - car.x, o.z - car.z) < 9);
    // Once begun it goes on for as long as it takes to be past: rolling again is not yet being through.
    car.past = car.still > 9 || facing ? 4 : Math.max(0, car.past - dt);
    const push = car.past > 0;
    for (let d = CAR.hl + 0.3; d < CAR.hl + reach; d += 0.8) {
      car.point(car.s + d, p);
      const gap = d - CAR.hl - 0.9;
      if (gap >= free) break;
      if (!push || d < CAR.hl + 0.6) for (const o of this.cars) {
        if (o !== car && Math.abs(o.x - p[0]) < 5 && Math.abs(o.z - p[1]) < 5 && inFootprint(o.foot, p[0], p[1], push ? 0.35 : 0.8)) {
          // Two in each other's way: the older one goes first. Never past one that waits ahead in the same line.
          if (push && o.still > 1 && o.id > car.id && Math.cos(o.yaw - car.yaw) < 0.6) continue;
          free = Math.min(free, gap - 0.8);
        }
      }
      for (const s of w.souls) if (Math.hypot(s.x - p[0], s.z - p[1]) < 1.35) {
        met = true;
        if (car.notice > NOTICE * (2 - s.seen)) free = Math.min(free, gap - 0.7);
      }
      for (const t of w.trams) for (const f of t.sections) {
        if (Math.abs(f.x - p[0]) > 60 || Math.abs(f.z - p[1]) > 60) continue;
        if (inFootprint(f, p[0], p[1], 1.2)) { free = Math.min(free, gap - 0.4); continue; }
        // One that stands may start at any moment.
        const ahead = Math.abs(t.speed) * TRAM + 5;
        // Already before it: on, and off the tracks.
        if (comes(t, f, p[0], p[1], 1.2, ahead) && !comes(t, f, car.x, car.z, 0.5, ahead + 6)) free = Math.min(free, gap - 0.4);
      }
    }
    car.notice = met ? car.notice + dt : Math.max(0, car.notice - dt * 2);
    // Someone who stays there is driven round, slowly, on whichever side there is room.
    car.clear = met ? 0 : car.clear + dt;
    if (car.round && car.clear > 2.5) car.round = 0;
    if (!car.round && met && car.still > 3) car.round = [2.7, -2.7].find((off) => {
      const was = car.aside;
      car.aside = off;
      let room = true;
      for (let d = -CAR.hl; d < CAR.hl + 9 && room; d += 1) {
        car.point(car.s + d, p);
        const [x, z] = p;
        room = this.streets.ground.open(x, z) && this.streets.ground.kind(x, z) !== TRACK && !w.souls.some((s) => Math.hypot(s.x - x, s.z - z) < 1.6) && !this.cars.some((o) => o !== car && inFootprint(o.foot, x, z, 1.1));
      }
      car.aside = was;
      return room;
    }) ?? 0;
    if (car.aside !== car.round) {
      const by = Math.max(-1, Math.min(1, car.round - car.aside)) * Math.min(1, dt * 1.6);
      car.aside = Math.abs(car.round - car.aside) < 0.03 ? car.round : car.aside + by;
    }
    // Onto the tracks only with room to come off them.
    const { ground } = this.streets;
    car.point(car.s + CAR.hl, p);
    if (ground.kind(p[0], p[1]) !== TRACK) {
      let onto = -1, off = -1;
      for (let d = CAR.hl; d < CAR.hl + reach + 14; d += 0.8) {
        car.point(car.s + d, p);
        const on = ground.kind(p[0], p[1]) === TRACK;
        if (on && onto < 0) onto = d;
        if (onto >= 0 && on) off = d;
        if (onto >= 0 && d > off + 4) break;
      }
      if (onto >= 0) {
        let room = true;
        for (let d = onto; d < off + BEYOND + CAR.hl && room; d += 0.9) {
          car.point(car.s + d, p);
          if (this.cars.some((o) => o !== car && o.speed < 5 && inFootprint(o.foot, p[0], p[1], 0.7))) room = false;
          // Every track of the crossing free for as long as it takes to be over the last of them.
          if (d <= off + 1) for (const t of w.trams) for (const f of t.sections) {
            if (Math.abs(f.x - p[0]) > 90 || Math.abs(f.z - p[1]) > 90) continue;
            if (comes(t, f, p[0], p[1], 1.2, Math.abs(t.speed) * (TRAM + (off - CAR.hl) / 6) + 5)) room = false;
          }
        }
        if (!room) free = Math.min(free, onto - CAR.hl - 1);
      }
    }
    // One at a time where roads meet.
    for (const m of car.meets) {
      const to = m.s - car.s;
      if (to > reach + 6) break;
      const owner = this.claims.get(m.node);
      const open = !owner || owner.parked;
      if (owner === car || (open && !this.before(car, m.node)) || (owner && car.still > 6 && owner.still > 3)) this.claims.set(m.node, car);
      else if (to > 3) { free = Math.min(free, to - CAR.hl - 3.2); break; }
    }
    top = Math.min(top, Math.sqrt(Math.max(0, free - 0.15) * 2 * BRAKE * 0.62), push ? 2 : TOP);
    if (free < 0.3) top = 0;
    const was = car.speed;
    car.speed += Math.max(-BRAKE * 1.35 * dt, Math.min(PULL * dt, top - car.speed));
    if (car.speed < 0.03 && top === 0) car.speed = 0;
    car.braking = car.speed < was - 0.4 * dt || car.speed < 0.2;
    car.still = car.speed < 0.25 ? car.still + dt : car.speed > 1.2 ? 0 : car.still;
    car.s += car.speed * dt;
    car.settle();
  }
}

/** 80 km/h, given the room for it. */
export const TOP_SPEED = 22.5;

/** A car with the player at the wheel, in the shape of `player.wheels`. Pointing along -z at heading 0, as the player. */
export class Driving {
  speed = 0;
  /** What the engine gives, 0 to 1: a wreck only rolls. */
  power = 1;
  constructor(public heading: number) {}

  drive(dt: number, forward: number, side: number, yaw: number): number {
    const f = this.power > 0 ? Math.max(-1, Math.min(1, forward)) : Math.min(0, forward) * (this.speed > 0.1 ? 1 : 0), s = Math.max(-1, Math.min(1, side));
    if (f > 0) this.speed += (this.speed < 0 ? 9 : 5.2 * this.power * (1 - this.speed / (TOP_SPEED * this.power))) * f * dt;
    else if (f < 0) this.speed = Math.max(-4, this.speed + (this.speed > 0 ? 10 : 3.5) * f * dt);
    this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), (f ? 0.25 : 1.6) * dt);
    // Tighter the slower it goes, and only as it rolls.
    const most = 1.75 * Math.min(1, Math.abs(this.speed) / 4) / (1 + Math.max(0, Math.abs(this.speed) - 6) * 0.075);
    const turn = -s * most * Math.sign(this.speed || 1) * dt;
    this.heading = Math.atan2(Math.sin(this.heading + turn), Math.cos(this.heading + turn));
    // The look follows the car round.
    const off = Math.atan2(Math.sin(this.heading - yaw), Math.cos(this.heading - yaw));
    return turn + (Math.abs(this.speed) > 1 ? off * (1 - Math.exp(-dt * 1.6)) : 0);
  }

  get velocity(): [number, number] { return [-Math.sin(this.heading) * this.speed, -Math.cos(this.heading) * this.speed]; }

  /** How hard it struck, in m/s, since last asked. */
  crash = 0;
  met(moved: number): void {
    const lost = Math.abs(this.speed) - moved;
    if (lost < 0.6) return;
    this.crash = Math.max(this.crash, lost);
    this.speed = Math.sign(this.speed) * Math.max(moved, Math.min(Math.abs(this.speed), 1.4));
  }
}
