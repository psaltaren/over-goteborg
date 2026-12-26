// "Växeln" itself: an old switchboard as tall as a door, with every courier's phone wired to it, standing where the
// light falls into Grand Central's hall. It can only be broken open when those it called are gone.

import { AdditiveBlending, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, SphereGeometry, Vector3, Mesh } from 'three';
import type { Physics, StaticCollider } from '../../physics';
import { STREET_Y } from '../geo';
import { boxes, type Box } from './things';

export const BOARD = { x: 58, z: -4, wide: 2.3, deep: 0.8, high: 2.5 } as const;
const LAMPS = { cols: 14, rows: 7 };
/** So much it takes each time before it gives. */
export const TOUGH = 150;

export class Board {
  readonly group = new Group();
  /** How many times it has been broken open, and what is left until the next. */
  smashed = 0;
  left: number = TOUGH;
  open = false;
  /** Broken, and yet someone is on the line. */
  awake = false;
  private readonly body: StaticCollider;
  private readonly lamps: InstancedMesh;
  private readonly glow: Mesh;
  private readonly colour = new Color();
  private time = 0;
  private shake = 0;

  constructor(parent: Group, private readonly physics: Physics) {
    const wood: Box[6] = [0.16, 0.085, 0.045], dark: Box[6] = [0.05, 0.032, 0.022], iron: Box[6] = [0.09, 0.09, 0.1], brass: Box[6] = [0.5, 0.34, 0.12], { wide: w, deep: d, high: h } = BOARD;
    const list: Box[] = [
      [w, 0.9, d, 0, 0.45, 0, wood], [w, 0.06, d + 0.32, 0, 0.93, 0.16, dark], [w, h - 0.95, d * 0.55, 0, (h + 0.95) / 2, -d * 0.2, wood],
      [w - 0.2, h - 1.25, 0.03, 0, (h + 0.95) / 2, d * 0.09, dark], [w + 0.12, 0.12, d * 0.7, 0, h + 0.05, -d * 0.18, dark], [0.1, h, 0.1, -w / 2, h / 2, 0, dark], [0.1, h, 0.1, w / 2, h / 2, 0, dark],
      [0.5, 0.36, 0.3, -0.75, h + 0.28, -0.1, iron], [0.5, 0.36, 0.3, 0.75, h + 0.28, -0.1, iron], [0.36, 0.25, 0.06, -0.75, h + 0.28, 0.08, dark], [0.36, 0.25, 0.06, 0.75, h + 0.28, 0.08, dark],
    ];
    for (let i = 0; i < 12; i++) list.push([0.035, 0.05, 0.035, -0.94 + i * 0.17, 0.98, 0.2, brass]);
    // The heap of phones before it, and the cords down to them.
    const r = (i: number) => { const v = Math.sin(i * 127.1) * 43758.5; return v - Math.floor(v); };
    for (let i = 0; i < 46; i++) list.push([0.075 + r(i) * 0.08, 0.012 + r(i + 9) * 0.03, 0.15, (r(i + 1) - 0.5) * 2.6, 0.02 + r(i + 2) * 0.16, 0.55 + r(i + 3) * 0.75, i % 4 ? dark : iron]);
    for (let i = 0; i < 16; i++) { const x = -1 + i * 0.133; list.push([0.014, 0.9 + r(i) * 0.5, 0.014, x, 0.62 + r(i) * 0.3, 0.36 + r(i + 5) * 0.1, i % 3 ? dark : [0.25, 0.03, 0.02]]); }
    this.group.add(new Mesh(boxes(list), new MeshBasicMaterial({ vertexColors: true })));
    // Shaded by hand: the hall has no lamps that fall on things.
    this.lamps = new InstancedMesh(new SphereGeometry(0.021, 6, 5), new MeshBasicMaterial({ color: 0xffffff, fog: false }), LAMPS.cols * LAMPS.rows);
    const m = new Matrix4();
    for (let i = 0; i < LAMPS.cols; i++) for (let j = 0; j < LAMPS.rows; j++) this.lamps.setMatrixAt(j * LAMPS.cols + i, m.makeTranslation(-0.94 + i * 0.145, 1.2 + j * 0.17, d * 0.09 + 0.03));
    this.group.add(this.lamps);
    this.glow = new Mesh(new PlaneGeometry(2.1, 1.3), new MeshBasicMaterial({ color: 0x200602, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false }));
    this.glow.position.set(0, 1.7, d * 0.09 + 0.06);
    this.group.add(this.glow);
    for (const x of [-0.75, 0.75]) { const horn = new Mesh(new CylinderGeometry(0.2, 0.07, 0.26, 12, 1, true).rotateX(Math.PI / 2).translate(x, h + 0.28, 0.2), new MeshBasicMaterial({ color: 0x3a2c14, side: 2 })); this.group.add(horn); }
    // Turned to the door one comes in by.
    this.group.position.set(BOARD.x, STREET_Y, BOARD.z);
    this.group.rotation.y = -Math.PI / 2;
    parent.add(this.group);
    const [hx, hz] = [d / 2 + 0.1, w / 2];
    this.body = physics.box({ x: BOARD.x - hx, y: STREET_Y, z: BOARD.z - hz }, { x: BOARD.x + hx, y: STREET_Y + h, z: BOARD.z + hz });
  }

  /** Whether a point is on it. */
  at(p: { x: number; y: number; z: number }): boolean { return Math.abs(p.x - BOARD.x) < 0.85 && Math.abs(p.z - BOARD.z) < BOARD.wide / 2 + 0.2 && p.y < STREET_Y + BOARD.high + 0.6; }

  /** The nearest point of it to someone. */
  near(p: { x: number; z: number }): { x: number; z: number } {
    const x = BOARD.deep / 2, z = BOARD.wide / 2;
    return { x: Math.max(BOARD.x - x, Math.min(BOARD.x + x, p.x)), z: Math.max(BOARD.z - z, Math.min(BOARD.z + z, p.z)) };
  }

  /** Struck: 'shut' while they still come, 'hurt', or 'broken' when it gives. */
  strike(force: number): 'shut' | 'hurt' | 'broken' {
    if (!this.open) return 'shut';
    this.left -= force;
    this.shake = 1;
    if (this.left > 0) return 'hurt';
    this.smashed++;
    this.open = false;
    this.left = TOUGH;
    return 'broken';
  }

  unlock(): void { this.open = true; this.left = TOUGH; }

  update(dt: number): void {
    this.time += dt;
    this.shake *= Math.exp(-dt * 8);
    const dead = this.smashed / 3, n = LAMPS.cols * LAMPS.rows, silent = this.smashed >= 3;
    for (let i = 0; i < n; i++) {
      const gone = (i * 0.618) % 1 < dead * 0.9, on = this.awake ? Math.sin(this.time * 1.3 + (i % LAMPS.cols) * 0.45) > 0.55 : !silent && !gone && Math.sin(this.time * (2 + ((i * 7) % 11)) + i * 2.4) > (this.open ? 0.75 : -0.1);
      this.lamps.setColorAt(i, on ? this.colour.setRGB(1.6, this.open ? 0.9 : 0.22, this.open ? 0.5 : 0.08) : this.colour.setRGB(0.04, 0.03, 0.025));
    }
    this.lamps.instanceColor!.needsUpdate = true;
    this.glow.visible = !silent || this.awake;
    (this.glow.material as MeshBasicMaterial).color.setRGB(this.open ? 0.02 : 0.10 + 0.05 * Math.sin(this.time * 5), 0.02, this.open ? 0.04 : 0.008);
    this.group.position.set(BOARD.x + Math.sin(this.time * 71) * 0.02 * this.shake, STREET_Y, BOARD.z + Math.sin(this.time * 57) * 0.02 * this.shake);
    this.group.rotation.z = silent ? Math.max(-0.16, this.group.rotation.z - dt * 0.4) : 0;
  }

  /** Somewhere on its face, for the sparks. */
  face(out: Vector3): Vector3 { return out.set(BOARD.x - 0.35, STREET_Y + 1.1 + Math.random() * 1.2, BOARD.z + (Math.random() - 0.5) * 2); }

  remove(): void {
    this.group.removeFromParent();
    this.physics.remove(this.body);
    for (const part of this.group.children as Mesh[]) { part.geometry.dispose(); (part.material as MeshBasicMaterial).dispose(); }
    this.lamps.dispose();
  }
}
