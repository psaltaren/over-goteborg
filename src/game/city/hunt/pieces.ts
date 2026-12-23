// What comes off: the part of a figure beyond a joint, cut out of its skin as it stood that moment, thrown with the
// blow and left to fall, roll and bleed by itself. The stump is drawn in by `Person.lose` and closed with a cap.

import { BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, Quaternion, Vector3, type Bone, type BufferAttribute, type Group, type Material, type SkinnedMesh } from 'three';
import type { HuntSounds } from './sounds';
import type { Marks } from './marks';
import type { Person } from './person';
import type { Surroundings } from './ragdoll';

const picks = new WeakMap<BufferGeometry, Map<string, Uint32Array>>();

/** The corners of every triangle that belongs to a joint and what hangs from it. Found once for each kind of figure. */
function corners(mesh: SkinnedMesh, joint: Bone): Uint32Array {
  const g = mesh.geometry;
  let of = picks.get(g);
  if (!of) picks.set(g, (of = new Map()));
  const known = of.get(joint.name);
  if (known) return known;
  const under = new Set<number>();
  joint.traverse((b) => { const i = mesh.skeleton.bones.indexOf(b as Bone); if (i >= 0) under.add(i); });
  const si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'), n = si.count, mine = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (under.has(si.getComponent(i, k))) w += sw.getComponent(i, k);
    if (w > 0.5) mine[i] = 1;
  }
  const index = g.getIndex() as BufferAttribute | null, out: number[] = [], count = index ? index.count : n;
  const at = (i: number) => (index ? index.getX(i) : i);
  for (let i = 0; i < count; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2); if (mine[a] + mine[b] + mine[c] >= 2) out.push(a, b, c); }
  const list = new Uint32Array(out);
  of.set(joint.name, list);
  return list;
}

const V = new Vector3();

/** The skin beyond a joint as it is posed now, its middle at the origin; `at` is where that is in the world. */
function skin(person: Person, joint: Bone, at: Vector3): BufferGeometry {
  const { mesh } = person, list = corners(mesh, joint), g = mesh.geometry, uv = g.getAttribute('uv');
  const seen = new Map<number, number>(), p: number[] = [], t: number[] = [], index: number[] = [];
  mesh.updateWorldMatrix(true, false);
  for (const i of list) {
    let k = seen.get(i);
    if (k === undefined) {
      seen.set(i, (k = seen.size));
      mesh.getVertexPosition(i, V).applyMatrix4(mesh.matrixWorld);
      p.push(V.x - at.x, V.y - at.y, V.z - at.z);
      t.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    }
    index.push(k);
  }
  const out = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(p, 3)).setAttribute('uv', new Float32BufferAttribute(t, 2));
  out.setIndex(index);
  out.computeVertexNormals();
  return out;
}

const STEP = 1 / 120, GRAVITY = 9.8;
const M = new Matrix4(), X = new Vector3(), Y = new Vector3(), Z = new Vector3();

export class Piece {
  readonly mesh: Mesh;
  /** Three points with a stick between each two: the least that has a place and a way it is turned. */
  readonly points: Vector3[];
  private readonly before: Vector3[];
  private readonly lengths: number[];
  private readonly turn0: Quaternion;
  private readonly offset = new Vector3();
  private readonly turn = new Quaternion();
  age = 0;
  still = false;
  private left = 0;
  private trail = 0;
  private landed = false;

  constructor(group: Group, person: Person, joint: string, end: string, private readonly thick: number, v: { x: number; y: number; z: number }, private readonly random: () => number = Math.random) {
    const bone = person.bones.get(joint)!;
    person.root.updateWorldMatrix(true, true);
    const a = bone.getWorldPosition(new Vector3()), b = person.bones.get(end)!.getWorldPosition(new Vector3());
    if (joint === 'head') b.copy(a).add(V.set(0, 0.16, 0));
    const long = b.clone().sub(a), side = new Vector3(long.y, -long.x, 0.001).normalize().multiplyScalar(Math.max(0.08, long.length() * 0.35));
    const c = a.clone().lerp(b, 0.5).add(side);
    this.points = [a, b, c];
    this.lengths = [a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)];
    this.mesh = new Mesh(skin(person, bone, a), person.mesh.material as Material);
    this.mesh.frustumCulled = false;
    group.add(this.mesh);
    this.turn0 = this.basis(new Quaternion()).invert();
    // Thrown end over end.
    const spin = () => (this.random() - 0.5) * 3.2;
    this.before = this.points.map((p) => new Vector3(p.x - (v.x + spin()) * STEP, p.y - (v.y + spin() * 0.6) * STEP, p.z - (v.z + spin()) * STEP));
    this.draw();
  }

  private basis(out: Quaternion): Quaternion {
    const [a, b, c] = this.points;
    X.copy(b).sub(a).normalize();
    Z.crossVectors(X, Y.copy(c).sub(a)).normalize();
    Y.crossVectors(Z, X);
    return out.setFromRotationMatrix(M.makeBasis(X, Y, Z));
  }

  private draw(): void {
    this.basis(this.turn).multiply(this.turn0);
    this.mesh.quaternion.copy(this.turn);
    this.mesh.position.copy(this.points[0]).add(this.offset);
  }

  /** The open end, for its cap. */
  get stump(): Vector3 { return this.points[0]; }

  kick(x: number, z: number): void { this.still = false; for (const b of this.before) { b.x -= x * STEP; b.z -= z * STEP; b.y -= 0.6 * STEP; } }

  update(dt: number, near: Surroundings, marks: Marks, sounds: HuntSounds): void {
    this.age += dt;
    if (this.still) return;
    this.left = Math.min(0.1, this.left + dt);
    const { points, before, thick } = this, floor = near.ground + thick, was = V.copy(points[0]).x, wz = points[0].z;
    let fast = 0;
    while (this.left >= STEP) {
      this.left -= STEP;
      fast = 0;
      points.forEach((p, i) => {
        const q = before[i], down = p.y < floor + 0.01;
        X.copy(p).sub(q);
        q.copy(p);
        // It rolls more than it slides.
        X.multiplyScalar(down ? 0.982 : 0.999);
        fast = Math.max(fast, X.length() / STEP);
        p.add(X);
        p.y -= GRAVITY * STEP * STEP;
      });
      for (let n = 0; n < 5; n++) {
        [[0, 1], [1, 2], [2, 0]].forEach(([a, b], i) => {
          X.copy(points[b]).sub(points[a]);
          const d = X.length() || 1e-5;
          X.multiplyScalar(((d - this.lengths[i]) / d) * 0.5);
          points[a].add(X);
          points[b].sub(X);
        });
        points.forEach((p, i) => {
          const q = before[i];
          if (p.y < floor) {
            // A dull bounce.
            const v = p.y - q.y;
            p.y = floor;
            q.y = floor + Math.min(0, v) * 0.22;
            if (v / STEP < -1.6) { if (!this.landed) sounds.play('splat', p); this.landed = true; }
          }
          for (const f of near.boxes) {
            const ux = p.x - f.x, uz = p.z - f.z, al = ux * f.dx + uz * f.dz, ac = -ux * f.dz + uz * f.dx, oa = f.hl + thick - Math.abs(al), oc = f.hw + thick - Math.abs(ac);
            if (oa <= 0 || oc <= 0 || p.y > near.ground + 1.4) continue;
            if (oa < oc) { const s = Math.sign(al) * oa; p.x += f.dx * s; p.z += f.dz * s; } else { const s = Math.sign(ac) * oc; p.x -= f.dz * s; p.z += f.dx * s; }
          }
          if (!near.open(p.x, p.z) && near.open(q.x, q.z)) { p.x = q.x; p.z = q.z; }
        });
      }
    }
    this.draw();
    this.trail += Math.hypot(points[0].x - was, points[0].z - wz);
    if (this.landed && this.trail > 0.35) { this.trail = 0; marks.lay('splash', points[0].x, near.ground + 0.3, points[0].z, 0.05 + this.random() * 0.06); }
    if (this.age > 1.2 && fast < 0.12) { this.still = true; marks.lay('pool', points[0].x, near.ground + 0.3, points[0].z, 0.16); }
    if (this.age > 7) this.still = true;
  }

  remove(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); }
}
