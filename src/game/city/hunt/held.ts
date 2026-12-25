// What people out in the rain have in their hands: an umbrella, or the telephone they read, film with or ring from. It
// is part of the figure's own shape, folded away to nothing until it is used, so that it takes no more to draw; and
// it is put in its place by itself, not by the skin, so that it can be dropped and stay where it fell.

import { BufferAttribute, BufferGeometry, Color, Matrix4, Quaternion, Vector3, type Bone, type Object3D } from 'three';
import { reach } from './limb';

/** The parts beyond a face's in `aFace`. */
const CLOTH = 6, SHAFT = 7, CASE = 8, SCREEN = 9;
const RIBS = 8;

interface Build { p: number[]; n: number[]; part: number[]; index: number[] }

function box(b: Build, part: number, w: number, h: number, d: number, y: number): void {
  for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const) {
    const at = b.p.length / 3, u = (ax + 1) % 3, v = (ax + 2) % 3, half = [w / 2, h / 2, d / 2];
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const c = [0, 0, 0], n = [0, 0, 0];
      c[ax] = half[ax] * s; c[u] = half[u] * i; c[v] = half[v] * j; n[ax] = s;
      b.p.push(c[0], c[1] + y, c[2]);
      b.n.push(...n);
      b.part.push(part);
    }
    b.index.push(...(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => i + at));
  }
}

/** An umbrella with its handle at the origin, and a telephone with its screen toward +z. */
function things(): Build {
  const b: Build = { p: [], n: [], part: [], index: [] };
  const rings = [[0, 0.82], [0.2, 0.79], [0.38, 0.71], [0.5, 0.6]], round = RIBS * 2;
  for (const [r, y] of rings) for (let i = 0; i < round; i++) {
    // The cloth hangs in a little between the ribs.
    const a = (i / round) * Math.PI * 2, rr = r * (i % 2 ? 0.93 : 1), n = new Vector3(Math.cos(a) * r * 1.5, 0.8, Math.sin(a) * r * 1.5).normalize();
    b.p.push(Math.cos(a) * rr, y + (i % 2 ? r * 0.03 : 0), Math.sin(a) * rr);
    b.n.push(n.x, n.y, n.z);
    b.part.push(CLOTH);
  }
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < round; i++) {
    const j = (i + 1) % round, a = k * round + i, c = k * round + j, d = a + round, e = c + round;
    b.index.push(a, c, e, a, e, d);
  }
  box(b, SHAFT, 0.011, 0.88, 0.011, 0.4);
  box(b, SHAFT, 0.026, 0.13, 0.026, -0.03);
  box(b, CASE, 0.074, 0.152, 0.009, 0);
  const at = b.p.length / 3;
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { b.p.push(x * 0.033, y * 0.07, 0.0052); b.n.push(0, 0, 1); b.part.push(SCREEN); }
  b.index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  return b;
}

/** Adds them to a figure's shape (after `mark`). */
export function equip(shape: BufferGeometry): void {
  const add = things(), many = add.part.length, was = shape.getAttribute('position').count, index = shape.getIndex()!;
  const grow = (name: string, more: (i: number, k: number) => number) => {
    const a = shape.getAttribute(name) as BufferAttribute, size = a.itemSize, old = a.array as Float32Array;
    const all = new (old.constructor as new (n: number) => Float32Array)((was + many) * size);
    // Interleaved or not, what is there is read by corner.
    for (let i = 0; i < was; i++) for (let k = 0; k < size; k++) all[i * size + k] = a.getComponent(i, k);
    for (let i = 0; i < many; i++) for (let k = 0; k < size; k++) all[(was + i) * size + k] = more(i, k);
    shape.setAttribute(name, new BufferAttribute(all, size, a.normalized));
  };
  grow('position', (i, k) => add.p[i * 3 + k]);
  grow('normal', (i, k) => add.n[i * 3 + k]);
  grow('uv', () => 0.1);
  // Hung on the root: no limb that comes off takes them along.
  grow('skinIndex', () => 0);
  grow('skinWeight', (_, k) => (k ? 0 : 1));
  grow('aFace', (i, k) => (k ? 0 : add.part[i]));
  const all = new Uint32Array(index.count + add.index.length);
  for (let i = 0; i < index.count; i++) all[i] = index.getX(i);
  add.index.forEach((v, i) => { all[index.count + i] = v + was; });
  shape.setIndex(new BufferAttribute(all, 1));
}

export const HELD_VERTEX = {
  head: 'uniform mat4 uProp;\nuniform float uHas;',
  /** After the skin: `part` is `aFace.x`. */
  body: /* glsl */ `
#ifdef USE_SKINNING
if (aFace.x > 5.5) {
  bool shown = aFace.x < 7.5 ? abs(uHas - 1.0) < 0.5 : abs(uHas - 2.0) < 0.5;
  transformed = shown ? (uProp * vec4(position, 1.0)).xyz : vec3(0.0);
  HELD_NORMAL
}
#endif`,
};
export const HELD_FRAGMENT = {
  head: 'uniform vec3 uTint;',
  map: /* glsl */ `
if (vPart.x > 5.5) diffuseColor = vec4(vPart.x < 6.5 ? uTint : vPart.x < 8.5 ? vec3(0.012) : vec3(3.1, 3.6, 4.2), 1.0);`,
};

/** Cloth as it is sold: mostly black, and some that is not. */
const TINTS = [0x0b0c0f, 0x0b0c0f, 0x10151f, 0x3a0d12, 0x0e2a2c, 0x5a4a1c, 0x2a2d33];

export type Use = 'none' | 'read' | 'film' | 'call';
/** Where the hand with the telephone is for each, as a share of how tall one is, and before and beside one (m). */
const HAND: Record<Exclude<Use, 'none'>, [number, number, number]> = { read: [-0.07, 0.735, 0.27], film: [-0.05, 0.9, 0.36], call: [-0.15, 0.835, 0.09] };

const P = new Vector3(), H = new Vector3(), X = new Vector3(), Y = new Vector3(), Z = new Vector3(), M = new Matrix4(), Q = new Quaternion(), ONE = new Vector3(1, 1, 1), UP = new Vector3(0, 1, 0);

export class Held {
  readonly prop = { value: new Matrix4() };
  readonly has = { value: 0 };
  readonly tint: { value: Color };
  /** What the right hand does with the telephone. */
  use: Use = 'none';
  private umbrella = false;
  private left = 0;
  private right = 0;
  private last: Exclude<Use, 'none'> = 'read';
  private sway = Math.random() * 9;
  /** Where it is, in the world. */
  private readonly at = new Vector3();
  private readonly turn = new Quaternion();
  private fallen: { v: Vector3; from: Quaternion; to: Quaternion; age: number } | null = null;

  constructor(private readonly root: Object3D, private readonly bones: Map<string, Bone>, private readonly mesh: Object3D, private readonly tall: number, private readonly random: () => number = Math.random) {
    this.tint = { value: new Color(TINTS[Math.floor(random() * TINTS.length)]) };
  }

  /** Under an umbrella from now on. */
  open(): void { this.umbrella = true; this.left = 1; this.has.value = 1; }
  get sheltered(): boolean { return this.umbrella; }
  /** Where the telephone is, for whoever reads it. */
  get place(): Vector3 { return this.at; }

  /** Lets go of whatever it is, with some of the speed one had. */
  drop(way: { x: number; z: number } = { x: 0, z: 0 }): void {
    this.use = 'none';
    if (this.fallen || !this.has.value) return;
    const wide = this.umbrella, side = this.random() * 6.28;
    if (!wide && this.right < 0.5) { this.has.value = 0; return; }
    this.umbrella = false;
    // An umbrella comes to rest on its edge and the end of its handle; a telephone on its face or its back.
    const to = new Quaternion().setFromAxisAngle(X.set(Math.cos(side), 0, Math.sin(side)), wide ? 2.02 : Math.PI / 2);
    this.fallen = { v: new Vector3(way.x * 0.5, wide ? 0.4 : 0.9, way.z * 0.5), from: this.turn.clone(), to, age: 0 };
  }

  /** After the clips: the arms, and what is in the hands. */
  pose(dt: number): void {
    const { root, bones, tall } = this;
    this.sway += dt;
    if (this.use !== 'none') this.last = this.use;
    this.left += ((this.umbrella ? 1 : 0) - this.left) * (1 - Math.exp(-dt * 9));
    this.right += ((this.use === 'none' ? 0 : 1) - this.right) * (1 - Math.exp(-dt * 7));
    if (!this.umbrella && !this.fallen) this.has.value = this.right > 0.35 ? 2 : 0;
    if (this.left > 0.02) {
      const hand = bones.get('hand_l')!, wave = Math.sin(this.sway * 1.7) * 0.012;
      root.updateWorldMatrix(true, true);
      const now = root.worldToLocal(hand.getWorldPosition(P));
      reach(bones.get('upperarm_l')!, bones.get('lowerarm_l')!, hand, root.localToWorld(now.lerp(X.set(0.23, tall * 0.665 + wave, 0.17), this.left)));
    }
    if (this.right > 0.02) {
      const hand = bones.get('hand_r')!, [x, y, z] = HAND[this.last], shake = this.last === 'film' ? Math.sin(this.sway * 5.3) * 0.006 : 0;
      root.updateWorldMatrix(true, true);
      const now = root.worldToLocal(hand.getWorldPosition(P));
      reach(bones.get('upperarm_r')!, bones.get('lowerarm_r')!, hand, root.localToWorld(now.lerp(X.set(x, tall * y + shake, z), this.right)));
    }
    if (this.fallen) return;
    if (this.umbrella) {
      bones.get('middle_01_l')!.getWorldPosition(this.at);
      root.getWorldQuaternion(this.turn).multiply(Q.setFromAxisAngle(X.set(1, 0, 0), 0.1 + Math.sin(this.sway * 1.1) * 0.03)).multiply(Q.setFromAxisAngle(X.set(0, 0, 1), 0.13 + Math.sin(this.sway * 1.4) * 0.03));
    } else if (this.has.value) {
      bones.get('middle_01_r')!.getWorldPosition(this.at);
      bones.get('head')!.getWorldPosition(H);
      H.y += 0.07;
      // The screen toward the one who holds it, and on its side to film.
      Z.copy(H).sub(this.at).normalize();
      X.crossVectors(UP, Z).normalize();
      Y.crossVectors(Z, X);
      this.turn.setFromRotationMatrix(this.last === 'film' ? M.makeBasis(Y, X.negate(), Z) : M.makeBasis(X, Y, Z));
      if (this.last !== 'call') this.at.addScaledVector(Y, 0.03);
      // At the ear, whatever the hand does.
      else this.at.copy(H).add(P.set(-0.092, -0.075, 0.02).applyQuaternion(root.getWorldQuaternion(Q)));
    }
  }

  /** Every frame it is seen, once the figure is where it is: on its way down, or put where it is drawn. */
  draw(dt: number, ground: number): void {
    if (!this.has.value) return;
    const f = this.fallen;
    if (f) {
      const wide = this.has.value === 1, rest = ground + (wide ? 0.34 : 0.012);
      f.age += dt;
      if (this.at.y > rest) {
        // The cloth holds the air.
        f.v.y = Math.max(f.v.y - 9.8 * dt, wide ? -2.1 : -20);
        this.at.addScaledVector(f.v, dt);
        this.at.y = Math.max(rest, this.at.y);
      } else if (wide && f.age < 6) this.turn.premultiply(Q.setFromAxisAngle(UP, Math.sin(f.age * 2.6) * dt * 0.35 * (1 - f.age / 6)));
      const k = Math.min(1, f.age / (wide ? 0.75 : 0.4));
      if (k < 1) this.turn.slerpQuaternions(f.from, f.to, k);
    }
    this.mesh.updateWorldMatrix(true, false);
    this.prop.value.copy(M.copy(this.mesh.matrixWorld).invert()).multiply(Q2.compose(this.at, this.turn, ONE));
  }
}
const Q2 = new Matrix4();
