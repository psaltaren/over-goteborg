// A body thrown: fifteen points with a weight each, held together by sticks as long as the bones they stand for, that
// fall, slide and pile up on the street and against the walls; the figure's own bones are then turned after them.
// No forces and no torque, only where each point was and is (Verlet), which never blows up.

import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import type { Footprint } from '../aside';
import { turnWorld } from './limb';
import type { Person } from './person';

/** The points, the bone each starts at, and how thick the body is there. */
const POINTS: Array<[string, number]> = [
  ['thigh_l', 0.11], ['thigh_r', 0.11], ['upperarm_l', 0.10], ['upperarm_r', 0.10], ['head', 0.11],
  ['calf_l', 0.065], ['calf_r', 0.065], ['foot_l', 0.05], ['foot_r', 0.05],
  ['lowerarm_l', 0.05], ['lowerarm_r', 0.05], ['hand_l', 0.04], ['hand_r', 0.04],
];
const [HL, HR, SL, SR, HEAD, KL, KR, FL, FR, EL, ER, WL, WR] = POINTS.map((_, i) => i);
/** Sticks of a fixed length; and pairs that only keep a least part of their first distance, so no joint folds shut. */
const STICKS: Array<[number, number]> = [
  [HL, HR], [SL, SR], [HL, SL], [HR, SR], [HL, SR], [HR, SL], [HEAD, SL], [HEAD, SR],
  [HL, KL], [KL, FL], [HR, KR], [KR, FR], [SL, EL], [EL, WL], [SR, ER], [ER, WR],
];
const APART: Array<[number, number, number]> = [
  [HL, FL, 0.45], [HR, FR, 0.45], [HEAD, HL, 0.86], [HEAD, HR, 0.86], [KL, KR, 0.8], [KL, SL, 0.42], [KR, SR, 0.42], [EL, HR, 0.6], [ER, HL, 0.6], [WL, HEAD, 0.5], [WR, HEAD, 0.5], [KL, SR, 0.42], [KR, SL, 0.42],
];
const GRAVITY = 9.8;
/** Cloth over wet stone: what stops a body is the same however fast it goes, so twice the speed goes four times as far. */
export const DRAG = 0.56;
/** A car stands this high over the street: what lies there goes under it, and only the wheels meet it. */
const UNDER = 0.36;

/** What the body may run into: the ground's height, walls, and whatever drives. */
/** Something solid that drives: a tram is a wall, a car has a bonnet to land on. */
export type Solid = Footprint & { car?: boolean; speed?: number };
export interface Surroundings { ground: number; open(x: number, z: number): boolean; boxes: Solid[] }
/** How high a car stands, so far along from its middle. */
const carTop = (along: number): number => (along > 1.1 || along < -1.95 ? 0.95 : along > 0.2 ? 0.95 + (1.1 - along) * 0.55 : 1.46);

export class Ragdoll {
  readonly points = POINTS.map(() => new Vector3());
  private readonly before = POINTS.map(() => new Vector3());
  private readonly lengths: number[];
  private readonly least: number[];
  private readonly frame0 = { hips: new Quaternion(), chest: new Quaternion(), pelvis: new Quaternion(), spine: [new Quaternion(), new Quaternion(), new Quaternion()], offset: new Vector3() };
  private readonly bones: Object3D[];
  /** Seconds since it was thrown, and how fast it moves now, m/s. */
  age = 0;
  speed = 0;
  private left = 0;

  /** @param v the blow: what each point gets of it is told by how high it is and a little chance. */
  constructor(private readonly person: Person, v: { x: number; y: number; z: number }, low: boolean, at?: { x: number; y: number; z: number }) {
    this.bones = POINTS.map(([name]) => person.bones.get(name)!);
    person.root.updateWorldMatrix(true, true);
    this.bones.forEach((b, i) => b.getWorldPosition(this.points[i]));
    const feet = person.root.position.y;
    this.lengths = STICKS.map(([a, b]) => this.points[a].distanceTo(this.points[b]));
    this.least = APART.map(([a, b, k]) => this.points[a].distanceTo(this.points[b]) * k);
    this.basis(HL, HR, this.frame0.hips);
    this.basis(SL, SR, this.frame0.chest);
    const pelvis = person.bones.get('pelvis')!;
    pelvis.getWorldQuaternion(this.frame0.pelvis);
    ['spine_01', 'spine_02', 'spine_03'].forEach((n, i) => person.bones.get(n)!.getWorldQuaternion(this.frame0.spine[i]));
    this.frame0.offset.copy(pelvis.getWorldPosition(new Vector3())).sub(this.middle(HL, HR, new Vector3())).applyQuaternion(this.frame0.hips.clone().invert());
    // A tram's front takes the whole body; a car takes the legs, and the head comes after.
    this.points.forEach((p, i) => {
      const h = Math.min(1, Math.max(0, (p.y - feet) / 1.7));
      const k = low ? 1.25 - 0.75 * h : 0.85 + 0.25 * h;
      const r = () => 1 + (Math.random() - 0.5) * 0.35;
      this.before[i].set(p.x - v.x * k * r() * STEP, p.y - v.y * r() * STEP, p.z - v.z * k * r() * STEP);
    });
    if (at) this.jolt(at, v, 1.4);
  }

  /** Struck again, standing or lying: what is near the place gets most of it. */
  jolt(at: { x: number; y: number; z: number }, v: { x: number; y: number; z: number }, k = 1): void {
    this.points.forEach((p, i) => {
      const w = Math.exp(-((p.x - at.x) ** 2 + (p.y - at.y) ** 2 + (p.z - at.z) ** 2) / 0.12) * k * STEP;
      this.before[i].x -= v.x * w;
      this.before[i].y -= v.y * w;
      this.before[i].z -= v.z * w;
    });
  }

  /** A wheel goes over it: whichever points are under one are pressed down and dragged along. Returns how many, and the highest of them in the body (the head is 4). */
  crush(f: Footprint, speed: number, ground: number, axle: number, track: number): { n: number; head: boolean; side: number; front: number } | null {
    let n = 0, head = false, side = 0, front = 0;
    this.points.forEach((p, i) => {
      if (p.y > ground + 0.5) return;
      const ux = p.x - f.x, uz = p.z - f.z, along = ux * f.dx + uz * f.dz, across = -ux * f.dz + uz * f.dx;
      if (Math.abs(Math.abs(along) - axle) > 0.34 || Math.abs(Math.abs(across) - track) > 0.22) return;
      n++;
      if (i === HEAD) head = true;
      side = Math.sign(across);
      front = Math.sign(along) * (Math.sign(speed) || 1);
      p.y = ground + POINTS[i][1];
      const k = speed * 0.22 * STEP;
      this.before[i].set(p.x - f.dx * k, p.y + 0.4 * STEP, p.z - f.dz * k);
    });
    return n ? { n, head, side, front } : null;
  }

  private middle(a: number, b: number, out: Vector3): Vector3 { return out.copy(this.points[a]).add(this.points[b]).multiplyScalar(0.5); }

  /** Which way the hips or the shoulders face: across from right to left, and up toward the other pair. */
  private basis(l: number, r: number, out: Quaternion): Quaternion {
    const x = X.copy(this.points[l]).sub(this.points[r]).normalize();
    const y = this.middle(SL, SR, Y).sub(this.middle(HL, HR, Z)).normalize();
    const z = Z.crossVectors(x, y).normalize();
    return out.setFromRotationMatrix(M.makeBasis(x, Y.crossVectors(z, x), z));
  }

  get middleOfHips(): Vector3 { return this.middle(HL, HR, new Vector3()); }

  update(dt: number, near: Surroundings): void {
    this.age += dt;
    this.left = Math.min(0.1, this.left + dt);
    while (this.left >= STEP) { this.left -= STEP; this.step(near); }
    this.dress();
  }

  private step(near: Surroundings): void {
    const { points, before } = this;
    let fast = 0;
    points.forEach((p, i) => {
      const thick = POINTS[i][1], q = before[i];
      V.copy(p).sub(q);
      q.copy(p);
      const lying = p.y < near.ground + thick + 0.012;
      if (lying) { const h = Math.hypot(V.x, V.z), k = h > 0 ? Math.max(0, 1 - (DRAG * GRAVITY * STEP * STEP) / h) : 0; V.x *= k; V.z *= k; V.y *= 0.968; } else V.multiplyScalar(0.9993);
      if (lying && V.lengthSq() < 1e-6) V.set(0, 0, 0);
      fast = Math.max(fast, V.length() / STEP);
      p.add(V);
      p.y -= GRAVITY * STEP * STEP;
    });
    this.speed = fast;
    for (let round = 0; round < 7; round++) {
      STICKS.forEach(([a, b], i) => pull(points[a], points[b], this.lengths[i], 0.5));
      APART.forEach(([a, b], i) => { if (points[a].distanceToSquared(points[b]) < this.least[i] ** 2) pull(points[a], points[b], this.least[i], 0.4); });
      points.forEach((p, i) => {
        const thick = POINTS[i][1], q = before[i];
        if (p.y < near.ground + thick) p.y = near.ground + thick;
        for (const f of near.boxes) {
          if (p.y > near.ground + 2.6) continue;
          const ux = p.x - f.x, uz = p.z - f.z, along = ux * f.dx + uz * f.dz, across = -ux * f.dz + uz * f.dx;
          const outAlong = f.hl + thick - Math.abs(along), outAcross = f.hw + thick - Math.abs(across);
          if (outAlong <= 0 || outAcross <= 0) continue;
          if (f.car) {
            const inside = Math.min(outAlong, outAcross), goes = Math.abs(f.speed ?? 0) > 0.8;
            if (p.y < near.ground + UNDER && (goes || inside > 0.35)) continue;
            // What is under it stays there until it has gone.
            if (goes && inside > 0.3 && q.y < near.ground + 0.62) { p.y = near.ground + UNDER; continue; }
            // Over the bonnet, if that is the shorter way out.
            const up = near.ground + carTop(along) + thick - p.y;
            if (up <= 0) continue;
            if (up < outAlong && up < outAcross) {
              // Carried along a little by what it lies on, and off it again.
              const v = (f.speed ?? 0) * STEP;
              p.y += up;
              q.x += (p.x - q.x - f.dx * v) * 0.004; q.z += (p.z - q.z - f.dz * v) * 0.004;
              continue;
            }
          }
          if (outAlong < outAcross) { const s = Math.sign(along) * outAlong; p.x += f.dx * s; p.z += f.dz * s; }
          else { const s = Math.sign(across) * outAcross; p.x += -f.dz * s; p.z += f.dx * s; }
        }
        if (p.y < near.ground + 4 && !near.open(p.x, p.z)) {
          // Back where it was, and most of its speed lost to the wall.
          if (near.open(q.x, q.z)) { p.x = q.x; p.z = q.z; }
          else q.set(p.x, q.y, p.z);
        }
      });
    }
  }

  /** Turns the figure's bones after the points. */
  private dress(): void {
    const { bones } = this.person, f = this.frame0;
    const hips = this.basis(HL, HR, new Quaternion()), chest = this.basis(SL, SR, new Quaternion());
    const root = this.person.root;
    root.updateWorldMatrix(true, false);
    const pelvis = bones.get('pelvis')!;
    const put = (bone: Object3D, world: Quaternion) => {
      bone.parent!.getWorldQuaternion(Q);
      bone.quaternion.copy(Q.invert().multiply(world));
      bone.updateWorldMatrix(false, false);
    };
    pelvis.parent!.updateWorldMatrix(true, false);
    this.middle(HL, HR, V).add(X.copy(f.offset).applyQuaternion(hips));
    pelvis.position.copy(pelvis.parent!.worldToLocal(V));
    const turnHips = hips.multiply(f.hips.clone().invert()), turnChest = chest.multiply(f.chest.clone().invert());
    put(pelvis, turnHips.clone().multiply(f.pelvis));
    ['spine_01', 'spine_02', 'spine_03'].forEach((n, i) => put(bones.get(n)!, turnHips.clone().slerp(turnChest, (i + 1) / 3).multiply(f.spine[i])));
    pelvis.updateWorldMatrix(false, true);
    const { gone } = this.person;
    const aim = (bone: string, end: string, point: number) => {
      if (gone.has(bone) || gone.has(end) && bone !== 'neck_01') return;
      const b = bones.get(bone)!;
      b.getWorldPosition(A);
      bones.get(end)!.getWorldPosition(B).sub(A).normalize();
      V.copy(this.points[point]).sub(A).normalize();
      turnWorld(b, Q2.setFromUnitVectors(B, V));
    };
    aim('neck_01', 'head', HEAD);
    aim('thigh_l', 'calf_l', KL); aim('calf_l', 'foot_l', FL);
    aim('thigh_r', 'calf_r', KR); aim('calf_r', 'foot_r', FR);
    aim('upperarm_l', 'lowerarm_l', EL); aim('lowerarm_l', 'hand_l', WL);
    aim('upperarm_r', 'lowerarm_r', ER); aim('lowerarm_r', 'hand_r', WR);
    this.person.lose();
  }
}

const STEP = 1 / 120;
const V = new Vector3(), X = new Vector3(), Y = new Vector3(), Z = new Vector3(), A = new Vector3(), B = new Vector3();
const Q = new Quaternion(), Q2 = new Quaternion(), M = new Matrix4();

/** Moves two points toward or from each other until they are `length` apart. */
function pull(a: Vector3, b: Vector3, length: number, k: number): void {
  V.copy(b).sub(a);
  const d = V.length() || 1e-5;
  V.multiplyScalar(((d - length) / d) * k);
  a.add(V);
  b.sub(V);
}
