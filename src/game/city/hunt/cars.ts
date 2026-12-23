// How the cars look: one shape for all, painted per car, with glass, wheels and lamps in a piece of their own so the
// paint does not colour them, and a light on the ground before each. The city's own make: no car that can be bought.

import { BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, DynamicDrawUsage, Euler, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, type Group } from 'three';
import type { Marks, Follower } from './marks';
import { dressed } from './person';
import type { Car } from './traffic';

type V = [number, number, number];
type C = [number, number, number];

class Sheet {
  private readonly p: number[] = [];
  private readonly n: number[] = [];
  private readonly c: number[] = [];
  /** A flat piece with four corners in order round it. */
  quad(a: V, b: V, c: V, d: V, paint: C): void { this.tri(a, b, c, paint); this.tri(a, c, d, paint); }
  tri(a: V, b: V, c: V, paint: C): void {
    const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(n[0], n[1], n[2]) || 1;
    for (const q of [a, b, c]) { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(...paint); }
  }
  add(g: BufferGeometry, paint: C): void {
    const s = g.toNonIndexed(), p = s.getAttribute('position'), n = s.getAttribute('normal');
    for (let i = 0; i < p.count; i++) { this.p.push(p.getX(i), p.getY(i), p.getZ(i)); this.n.push(n.getX(i), n.getY(i), n.getZ(i)); this.c.push(...paint); }
    s.dispose();
    g.dispose();
  }
  build(): BufferGeometry {
    return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(this.p, 3)).setAttribute('normal', new Float32BufferAttribute(this.n, 3)).setAttribute('color', new Float32BufferAttribute(this.c, 3));
  }
}

const WHITE: C = [1, 1, 1], GLASS: C = [0.035, 0.045, 0.06], RUBBER: C = [0.018, 0.018, 0.02], RIM: C = [0.32, 0.33, 0.35], TRIM: C = [0.025, 0.026, 0.03];

/** The painted parts: the body from tail to nose as rings, the roof and its pillars. The nose points along +z; `bent` it has met something. */
function shell(bent = false): BufferGeometry {
  const s = new Sheet();
  const rings: Array<[z: number, low: number, top: number, half: number]> = bent ? [
    [-2.14, 0.42, 0.86, 0.74], [-2.04, 0.3, 0.98, 0.84], [-1.6, 0.24, 1.02, 0.89], [-0.6, 0.22, 1.0, 0.9], [0.86, 0.22, 0.99, 0.91], [1.12, 0.24, 1.0, 0.93], [1.34, 0.3, 1.13, 0.9], [1.58, 0.3, 0.93, 0.95], [1.78, 0.36, 0.86, 0.86], [1.88, 0.44, 0.7, 0.72],
  ] : [
    [-2.14, 0.42, 0.86, 0.74], [-2.04, 0.3, 0.98, 0.84], [-1.6, 0.24, 1.02, 0.89], [-0.6, 0.22, 1.0, 0.9], [0.9, 0.22, 0.98, 0.9], [1.5, 0.24, 0.9, 0.88], [1.96, 0.3, 0.78, 0.82], [2.14, 0.4, 0.66, 0.7],
  ];
  const ring = ([z, low, top, half]: (typeof rings)[number]): V[] => {
    const waist = low + (top - low) * 0.55;
    // Pushed in askew: one side further than the other.
    if (bent && z > 1.2) { const w = (x: number) => z - 0.13 * (x > 0 ? 1 : 0) * (z - 1.2) * 2; return [[-half * 0.94, low, w(-1)], [-half, waist, w(-1)], [-half * 0.93, top - 0.05, w(-1)], [-half * 0.82, top + 0.05, w(-1)], [half * 0.82, top - 0.07, w(1)], [half * 0.93, top - 0.1, w(1)], [half, waist, w(1)], [half * 0.94, low + 0.05, w(1)]]; }
    return [[-half * 0.94, low, z], [-half, waist, z], [-half * 0.93, top - 0.05, z], [-half * 0.82, top, z], [half * 0.82, top, z], [half * 0.93, top - 0.05, z], [half, waist, z], [half * 0.94, low, z]];
  };
  for (let i = 1; i < rings.length; i++) {
    const a = ring(rings[i - 1]), b = ring(rings[i]);
    for (let k = 1; k < a.length; k++) s.quad(a[k - 1], a[k], b[k], b[k - 1], WHITE);
  }
  for (const r of [rings[0], rings[rings.length - 1]]) { const a = ring(r); for (let k = 2; k < a.length; k++) s.tri(a[0], a[k - 1], a[k], WHITE); }
  const { low, high } = CABIN;
  s.quad([-high.x, high.y, high.back], [high.x, high.y, high.back], [high.x, high.y, high.front], [-high.x, high.y, high.front], WHITE);
  // The pillars, just outside the glass: the corners, and one between the doors.
  for (const x of [-1, 1]) {
    const post = (z0: number, z1: number, w0: number, w1: number) => s.quad([x * (low.x + 0.006), low.y, z0 - w0], [x * (low.x + 0.006), low.y, z0 + w0], [x * (high.x + 0.006), high.y, z1 + w1], [x * (high.x + 0.006), high.y, z1 - w1], WHITE);
    post(low.back + 0.12, high.back + 0.07, 0.14, 0.08);
    post(-0.28, -0.36, 0.045, 0.045);
    post(low.front - 0.05, high.front - 0.035, 0.05, 0.035);
    // Mirrors.
    s.quad([x * 0.88, 0.98, 0.72], [x * 1.04, 1.0, 0.7], [x * 1.04, 1.12, 0.7], [x * 0.9, 1.12, 0.72], WHITE);
  }
  return s.build();
}
const CABIN = { low: { x: 0.79, y: 0.97, back: -1.95, front: 1.12 }, high: { x: 0.6, y: 1.46, back: -1.32, front: 0.22 } };

/** All that is not painted. */
function rest(police: boolean, bent = false): BufferGeometry {
  const s = new Sheet(), { low, high } = CABIN, nose = bent ? 1.94 : 2.165;
  const at = (l: typeof low, x: number, z: number): V => [x * l.x, l.y, z];
  s.quad(at(low, -1, low.front), at(low, 1, low.front), at(high, 1, high.front), at(high, -1, high.front), GLASS);
  // Cracked: a star where a head was, and long runs out from it.
  if (bent) {
    const on = (u: number, v: number): V => [u * (low.x + (high.x - low.x) * v), low.y + (high.y - low.y) * v + 0.008, low.front + (high.front - low.front) * v + 0.008];
    const line = (u0: number, v0: number, u1: number, v1: number, w: number) => { const d = Math.hypot(u1 - u0, v1 - v0) || 1, nu = (-(v1 - v0) / d) * w, nv = ((u1 - u0) / d) * w; s.quad(on(u0 - nu, v0 - nv), on(u0 + nu, v0 + nv), on(u1 + nu * 0.4, v1 + nv * 0.4), on(u1 - nu * 0.4, v1 - nv * 0.4), [0.5, 0.55, 0.6]); };
    for (let i = 0; i < 15; i++) { const a = i * 0.42 + (i % 3) * 0.09, far = 0.3 + ((i * 7) % 5) * 0.13, k = (r: number, b = 0): [number, number] => [Math.max(-0.96, Math.min(0.96, 0.25 + Math.cos(a + b) * r)), Math.max(0.03, Math.min(0.97, 0.5 + Math.sin(a + b) * r))]; line(...k(0.03), ...k(far * 0.5), 0.012); line(...k(far * 0.5), ...k(far, 0.14), 0.008); if (i % 2) line(...k(far * 0.35), ...k(far * 0.33, 0.42), 0.007); }
  }
  s.quad(at(low, -1, low.back), at(low, 1, low.back), at(high, 1, high.back), at(high, -1, high.back), GLASS);
  for (const x of [-1, 1]) {
    s.quad(at(low, x, low.back), at(low, x, low.front), at(high, x, high.front), at(high, x, high.back), GLASS);
    for (const z of [-1.35, 1.35]) {
      s.add(new CylinderGeometry(0.375, 0.375, 0.02, 18).rotateZ(Math.PI / 2).translate(x * 0.893, 0.34, z), TRIM);
      s.add(new CylinderGeometry(0.315, 0.315, 0.2, 18).rotateZ(Math.PI / 2).translate(x * 0.815, 0.315, z), RUBBER);
      s.add(new CylinderGeometry(0.2, 0.2, 0.02, 10).rotateZ(Math.PI / 2).translate(x * 0.912, 0.315, z), RIM);
    }
    const lamp = (z: number, y: number, h: number, a: number, b: number, lean: number, paint: C) => s.quad([x * a, y, z], [x * b, y, z - Math.sign(z) * lean], [x * b, y + h, z - Math.sign(z) * (lean + 0.02)], [x * a, y + h, z - Math.sign(z) * 0.03], paint);
    // One of the lamps does not outlive it.
    lamp(nose, 0.56, 0.1, 0.4, 0.74, 0.1, bent && x > 0 ? [0.12, 0.12, 0.13] : [34, 31, 26]);
    lamp(-2.165, 0.68, 0.12, 0.42, 0.79, 0.09, [26, 0.5, 0.3]);
    // Along the doors.
    s.quad([x * 0.904, 0.34, -0.95], [x * 0.904, 0.34, 0.95], [x * 0.904, 0.42, 0.95], [x * 0.904, 0.42, -0.95], TRIM);
    // One broad band and no squares: a police car, but no country's.
    if (police) s.quad([x * 0.91, 0.6, -1.7], [x * 0.91, 0.6, 1.7], [x * 0.908, 0.76, 1.7], [x * 0.908, 0.76, -1.7], [0.02, 0.2, 0.22]);
  }
  s.quad([-0.34, 0.42, nose - 0.015], [0.34, 0.42, nose - 0.015], [0.34, 0.52, nose - 0.005], [-0.34, 0.52, nose - 0.005], TRIM);
  s.quad([-0.26, 0.5, -2.16], [0.26, 0.5, -2.16], [0.26, 0.61, -2.16], [-0.26, 0.61, -2.16], [0.8, 0.8, 0.78]);
  if (police) for (const x of [-1, 1]) s.quad([x * 0.12, 1.5, -0.42], [x * 0.52, 1.5, -0.42], [x * 0.52, 1.6, -0.42], [x * 0.12, 1.6, -0.42], [1, 5, 40]);
  return s.build();
}

/** Where blood lands on a car: the nose, the bonnet and the windscreen, each with its place in the picture of it. */
function stained(bent: boolean): BufferGeometry {
  const p: number[] = [], n: number[] = [], t: number[] = [], z = bent ? 1.97 : 2.185, top = bent ? 1.08 : 0.94;
  const quad = (a: V, b: V, c: V, d: V, normal: V, v0: number, v1: number) => { for (const [q, u, v] of [[a, 0, v0], [b, 1, v0], [c, 1, v1], [a, 0, v0], [c, 1, v1], [d, 0, v1]] as Array<[V, number, number]>) { p.push(...q); n.push(...normal); t.push(u, v); } };
  const { low, high } = CABIN;
  quad([-0.72, 0.38, z], [0.72, 0.38, z], [0.7, 0.72, z - 0.02], [-0.7, 0.72, z - 0.02], [0, 0, 1], 0, 0.3);
  quad([-0.7, 0.72, z - 0.02], [0.7, 0.72, z - 0.02], [0.74, top, 1.5], [-0.74, top, 1.5], [0, 0.95, 0.3], 0.3, 0.52);
  quad([-0.74, top, 1.5], [0.74, top, 1.5], [0.76, 1.0, 1.12], [-0.76, 1.0, 1.12], [0, 1, 0], 0.52, 0.7);
  quad([-low.x, low.y + 0.015, low.front + 0.02], [low.x, low.y + 0.015, low.front + 0.02], [high.x, high.y, high.front + 0.02], [-high.x, high.y, high.front + 0.02], [0, 0.88, 0.47], 0.7, 1);
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(p, 3)).setAttribute('normal', new Float32BufferAttribute(n, 3)).setAttribute('uv', new Float32BufferAttribute(t, 2));
}

/** Splashes, thick in the middle and thin at the edge, so that more of them show the more there is. */
function splashes(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Many small drops, a few large ones, and what runs down from them.
  for (let i = 0; i < 420; i++) {
    const big = r() ** 7, x = 128 + (r() + r() - 1) * 128, y = r() * 256, d = 1.4 + big * 26, a = 0.35 + r() * 0.65;
    const s = g.createRadialGradient(x, y, 0, x, y, d);
    s.addColorStop(0, `rgba(52,4,3,${a})`); s.addColorStop(0.7, `rgba(46,3,3,${a * 0.8})`); s.addColorStop(1, 'rgba(46,3,3,0)');
    g.fillStyle = s;
    g.beginPath(); g.ellipse(x, y, d, d * (0.8 + r() * 1.4), r() * 3, 0, 7); g.fill();
    if (big > 0.12) for (let k = 0; k < 3; k++) { g.fillStyle = `rgba(44,3,3,${a * (0.6 + r() * 0.4)})`; g.fillRect(x + (r() - 0.5) * d * 1.3, y, 1 + r() * 2, d * 0.6 + r() * 46); }
  }
  return new CanvasTexture(c);
}

/** What the cars of a wet December are painted: mostly grey, black and white. */
const PAINTS = [0x1b1d21, 0x2c3036, 0x8d9298, 0xc9ccd0, 0xd8d8d4, 0x5a6068, 0x23344f, 0x6a1a1c, 0x33443a, 0x9a8f7c];
export const POLICE = 0xe6e8ea;

export class CarModels {
  private readonly bodies: InstancedMesh;
  private readonly details: InstancedMesh;
  private readonly marked: InstancedMesh;
  /** The same, once they have met something. */
  private readonly bent: { bodies: InstancedMesh; details: InstancedMesh; marked: InstancedMesh };
  /** The bloodiest of them, and what is on it. */
  private readonly stains: Mesh<BufferGeometry, MeshBasicMaterial>[];
  private readonly lean = new Euler(0, 0, 0, 'YXZ');
  private readonly beams = new Map<Car, { beam: Follower; shade: Follower }>();
  private readonly m = new Matrix4();
  private readonly colour = new Color();

  constructor(group: Group, private readonly most: number, private readonly marks: Marks) {
    const make = (g: BufferGeometry, n: number) => {
      const mesh = new InstancedMesh(g, dressed(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })), n);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      group.add(mesh);
      return mesh;
    };
    this.bodies = make(shell(), most);
    this.details = make(rest(false), most);
    this.marked = make(rest(true), 3);
    this.bent = { bodies: make(shell(true), 4), details: make(rest(false, true), 4), marked: make(rest(true, true), 1) };
    for (const m of [this.bodies, this.bent.bodies]) m.setColorAt(0, this.colour.set(1, 1, 1));
    const map = splashes();
    this.stains = [false, true].map((b) => {
      const mesh = new Mesh(stained(b), dressed(new MeshBasicMaterial({ map, alphaTest: 0.5, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })));
      mesh.matrixAutoUpdate = mesh.visible = false;
      group.add(mesh);
      return mesh;
    });
  }

  /** After the cars have moved. `police` are drawn in their own dress; `height` gives the ground. */
  update(cars: Car[], police: Set<Car>, height: (car: Car) => number, evening: number): void {
    let n = 0, plain = 0, own = 0, bent = 0, bentPlain = 0, bentOwn = 0, red = 0.04;
    for (const s of this.stains) s.visible = false;
    for (const car of cars) {
      if (n + bent >= this.most) break;
      const y = height(car), { wear } = car, broken = wear.bent && bent < 4;
      this.m.makeRotationFromEuler(this.lean.set(wear.pitch, car.yaw, wear.roll, 'YXZ')).setPosition(car.x, y + wear.heave, car.z);
      this.colour.set(police.has(car) ? POLICE : PAINTS[car.look % PAINTS.length]);
      if (broken) {
        this.bent.bodies.setMatrixAt(bent, this.m);
        this.bent.bodies.setColorAt(bent++, this.colour);
        if (police.has(car) && !bentOwn) this.bent.marked.setMatrixAt(bentOwn++, this.m);
        else this.bent.details.setMatrixAt(bentPlain++, this.m);
      } else {
        this.bodies.setMatrixAt(n, this.m);
        this.bodies.setColorAt(n++, this.colour);
        if (police.has(car) && own < 3) this.marked.setMatrixAt(own++, this.m);
        else this.details.setMatrixAt(plain++, this.m);
      }
      if (wear.blood > red && this.marks.bloody) {
        red = wear.blood;
        this.stains[broken ? 0 : 1].visible = false;
        const s = this.stains[broken ? 1 : 0];
        s.visible = true;
        s.matrix.copy(this.m);
        s.material.alphaTest = 0.94 - wear.blood * 0.42;
      }
      let on = this.beams.get(car);
      if (!on) this.beams.set(car, (on = { beam: this.marks.follow('beam'), shade: this.marks.follow('shade') }));
      const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw);
      on.beam.set(car.x + sin * 7.4, y, car.z + cos * 7.4, 2.7, 5.4, car.yaw + Math.PI, evening * (wear.dead ? 0 : wear.bent ? 0.55 : 1));
      on.shade.set(car.x, y, car.z, 1.25, 2.6, car.yaw, 0.85);
    }
    for (const [car, on] of this.beams) if (!cars.includes(car)) { on.beam.remove(); on.shade.remove(); this.beams.delete(car); }
    this.bodies.count = n;
    this.details.count = plain;
    this.marked.count = own;
    this.bent.bodies.count = bent;
    this.bent.details.count = bentPlain;
    this.bent.marked.count = bentOwn;
    for (const mesh of [this.bodies, this.details, this.marked, this.bent.bodies, this.bent.details, this.bent.marked]) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
  }
}
