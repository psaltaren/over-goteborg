// How the cars look: one shape for all, painted per car, with glass, wheels and lamps in a piece of their own so the
// paint does not colour them, and a light on the ground before each. The city's own make: no car that can be bought.

import { BufferGeometry, Color, CylinderGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, type Group } from 'three';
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

/** The painted parts: the body from tail to nose as rings, the roof and its pillars. The nose points along +z. */
function shell(): BufferGeometry {
  const s = new Sheet();
  const rings: Array<[z: number, low: number, top: number, half: number]> = [
    [-2.14, 0.42, 0.86, 0.74], [-2.04, 0.3, 0.98, 0.84], [-1.6, 0.24, 1.02, 0.89], [-0.6, 0.22, 1.0, 0.9], [0.9, 0.22, 0.98, 0.9], [1.5, 0.24, 0.9, 0.88], [1.96, 0.3, 0.78, 0.82], [2.14, 0.4, 0.66, 0.7],
  ];
  const ring = ([z, low, top, half]: (typeof rings)[number]): V[] => {
    const waist = low + (top - low) * 0.55;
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
function rest(police: boolean): BufferGeometry {
  const s = new Sheet(), { low, high } = CABIN;
  const at = (l: typeof low, x: number, z: number): V => [x * l.x, l.y, z];
  s.quad(at(low, -1, low.front), at(low, 1, low.front), at(high, 1, high.front), at(high, -1, high.front), GLASS);
  s.quad(at(low, -1, low.back), at(low, 1, low.back), at(high, 1, high.back), at(high, -1, high.back), GLASS);
  for (const x of [-1, 1]) {
    s.quad(at(low, x, low.back), at(low, x, low.front), at(high, x, high.front), at(high, x, high.back), GLASS);
    for (const z of [-1.35, 1.35]) {
      s.add(new CylinderGeometry(0.375, 0.375, 0.02, 18).rotateZ(Math.PI / 2).translate(x * 0.893, 0.34, z), TRIM);
      s.add(new CylinderGeometry(0.315, 0.315, 0.2, 18).rotateZ(Math.PI / 2).translate(x * 0.815, 0.315, z), RUBBER);
      s.add(new CylinderGeometry(0.2, 0.2, 0.02, 10).rotateZ(Math.PI / 2).translate(x * 0.912, 0.315, z), RIM);
    }
    const lamp = (z: number, y: number, h: number, a: number, b: number, lean: number, paint: C) => s.quad([x * a, y, z], [x * b, y, z - Math.sign(z) * lean], [x * b, y + h, z - Math.sign(z) * (lean + 0.02)], [x * a, y + h, z - Math.sign(z) * 0.03], paint);
    lamp(2.165, 0.56, 0.1, 0.4, 0.74, 0.1, [34, 31, 26]);
    lamp(-2.165, 0.68, 0.12, 0.42, 0.79, 0.09, [26, 0.5, 0.3]);
    // Along the doors.
    s.quad([x * 0.904, 0.34, -0.95], [x * 0.904, 0.34, 0.95], [x * 0.904, 0.42, 0.95], [x * 0.904, 0.42, -0.95], TRIM);
    // One broad band and no squares: a police car, but no country's.
    if (police) s.quad([x * 0.91, 0.6, -1.7], [x * 0.91, 0.6, 1.7], [x * 0.908, 0.76, 1.7], [x * 0.908, 0.76, -1.7], [0.02, 0.2, 0.22]);
  }
  s.quad([-0.34, 0.42, 2.15], [0.34, 0.42, 2.15], [0.34, 0.52, 2.16], [-0.34, 0.52, 2.16], TRIM);
  s.quad([-0.26, 0.5, -2.16], [0.26, 0.5, -2.16], [0.26, 0.61, -2.16], [-0.26, 0.61, -2.16], [0.8, 0.8, 0.78]);
  if (police) for (const x of [-1, 1]) s.quad([x * 0.12, 1.5, -0.42], [x * 0.52, 1.5, -0.42], [x * 0.52, 1.6, -0.42], [x * 0.12, 1.6, -0.42], [1, 5, 40]);
  return s.build();
}

/** What the cars of a wet December are painted: mostly grey, black and white. */
const PAINTS = [0x1b1d21, 0x2c3036, 0x8d9298, 0xc9ccd0, 0xd8d8d4, 0x5a6068, 0x23344f, 0x6a1a1c, 0x33443a, 0x9a8f7c];
export const POLICE = 0xe6e8ea;

export class CarModels {
  private readonly bodies: InstancedMesh;
  private readonly details: InstancedMesh;
  private readonly marked: InstancedMesh;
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
    this.bodies.setColorAt(0, this.colour.set(1, 1, 1));
  }

  /** After the cars have moved. `police` are drawn in their own dress; `height` gives the ground. */
  update(cars: Car[], police: Set<Car>, height: (car: Car) => number, evening: number): void {
    let n = 0, plain = 0, own = 0;
    for (const car of cars) {
      if (n >= this.most) break;
      const y = height(car);
      this.m.makeRotationY(car.yaw).setPosition(car.x, y, car.z);
      this.bodies.setMatrixAt(n, this.m);
      this.bodies.setColorAt(n++, this.colour.set(police.has(car) ? POLICE : PAINTS[car.look % PAINTS.length]));
      if (police.has(car) && own < 3) this.marked.setMatrixAt(own++, this.m);
      else this.details.setMatrixAt(plain++, this.m);
      let on = this.beams.get(car);
      if (!on) this.beams.set(car, (on = { beam: this.marks.follow('beam'), shade: this.marks.follow('shade') }));
      const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw);
      on.beam.set(car.x + sin * 7.4, y, car.z + cos * 7.4, 2.7, 5.4, car.yaw + Math.PI, evening);
      on.shade.set(car.x, y, car.z, 1.25, 2.6, car.yaw, 0.85);
    }
    for (const [car, on] of this.beams) if (!cars.includes(car)) { on.beam.remove(); on.shade.remove(); this.beams.delete(car); }
    this.bodies.count = n;
    this.details.count = plain;
    this.marked.count = own;
    for (const mesh of [this.bodies, this.details, this.marked]) mesh.instanceMatrix.needsUpdate = true;
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true;
  }
}
