// The people in Göteborg Grand Central's hall (`grandCentral.ts`): in through a door and down to a train, up from one and
// out, now and then a halt before the departures; some sit on the benches. All one draw. Nobody walks through anybody:
// they slip by one another and the player (`apart`), wait their turn on the escalators, and each has a body to walk into.

import type { InstancedMesh, Vector3 } from 'three';
import { passengerLook } from '../crowd';
import { drawFigure, figureMesh, hideFigure, paintFigure } from '../figures';
import type { Physics, StaticCollider } from '../physics';
import { STREET_Y } from './geo';
import { HALL_DOORS, inRooms } from './grandCentral';
import { apart, type Bodied } from './hunt/fight';

type Spot = [number, number];
interface Way { /** Where it lies out of sight, and the way from there into the nave. */ from: Spot[]; down?: boolean }

const PACE = 1.35;
/** How steeply the escalators fall, and how far along them someone is out of sight. */
const FALL = Math.tan(Math.PI / 6), GONE = 9;
/** The escalators either side of the stair: down by the one, up by the other, so far from the middle. */
const LANE = 2.25;
/** Nobody goes nearer anybody than this where there is no room to step aside. */
const ROOM = 0.66;
const SEATS: Array<[number, number, number]> = [[41.1, -3.75, 0], [42.8, -4.25, Math.PI], [50.9, -3.75, 0], [61.2, -4.25, Math.PI], [73.8, -3.75, 0]];

/** The ways in and out: the three doors, and the two wells down to the platforms. */
export function ways(wells: Array<{ x0: number; x1: number; z0: number; z1: number }>): Way[] {
  return [
    ...HALL_DOORS.map((d): Way => ({ from: [[d.x - d.nx * 0.35, d.z - d.nz * 0.35], [d.x - d.nx * 5, d.z - d.nz * 5]] })),
    ...wells.map((w): Way => {
      const z = (w.z0 + w.z1) / 2, in_ = z < -4 ? -8 : 1.5;
      return { from: [[w.x1 - GONE, z], [w.x1 + 1.1, z], [w.x1 + 1.1, in_], [w.x0 - 3, in_]], down: true };
    }),
  ];
}

interface Walker extends Bodied { slot: number; way: Spot[]; wait: number; yaw: number; out: boolean; body: StaticCollider | null; speed: number }

/** How many are about in the hall at an hour of the day, of so many at the most. */
export function about(hours: number, most: number): number {
  const rush = Math.max(Math.exp(-(((hours - 8) / 1.3) ** 2)), Math.exp(-(((hours - 16.8) / 1.8) ** 2)));
  const open = hours > 5 && hours < 23.5 ? 0.35 : 0.08;
  return Math.round(most * Math.min(1, open + 0.65 * rush));
}

export class HallLife {
  readonly mesh: InstancedMesh;
  private readonly walkers: Walker[] = [];
  private readonly ways: Way[];
  private clock = 0;
  private seed = 11;
  private awake = false;
  /** How many are about now: the walkers after them are away. */
  private n = 0;

  constructor(private readonly physics: Physics, private readonly wells: Array<{ x0: number; x1: number; z0: number; z1: number }>, private readonly most: number) {
    this.ways = ways(wells);
    this.mesh = figureMesh(most + SEATS.length);
    this.mesh.name = 'hall-life';
    this.mesh.visible = false;
    for (let i = 0; i < most + SEATS.length; i++) paintFigure(this.mesh, i, passengerLook(i, 31, { busy: 0.6, season: 'winter', wet: false }));
    for (let i = 0; i < most; i++) {
      const w: Walker = { slot: i, x: 0, z: 0, firm: 0.2, way: [], wait: 0, yaw: 0, out: false, body: null, speed: PACE * (0.85 + this.random() * 0.35) };
      this.walkers.push(w);
      // Spread along their ways to begin with, not all at the doors at once.
      this.send(w);
      for (let t = this.random() * 45; t > 0; t -= 0.5) this.step(w, 0.5, null, 0);
    }
  }

  private random(): number {
    return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647;
  }

  /** Off from one end to another, by a lane of their own through the nave. */
  private send(w: Walker): void {
    const a = Math.floor(this.random() * this.ways.length), b = (a + 1 + Math.floor(this.random() * (this.ways.length - 1))) % this.ways.length;
    const [from, to] = [this.ways[a], this.ways[b]];
    const side = () => (this.random() - 0.5) * 1.6;
    const lane = (w: Way, up: boolean) => w.from.map(([x, z], i): Spot => (w.down && i < 2 ? [x, z + (up ? LANE : -LANE)] : [x, z + side() * (x > 84 || x < 22 ? 0.6 : 1)]));
    const path = [...lane(from, true), ...lane(to, false).reverse()];
    // Some stop to read the departures first.
    if (this.random() < 0.35) path.splice(from.from.length, 0, [60 + this.random() * 4, -1 + this.random() * 4]);
    [w.x, w.z] = path[0];
    w.way = path.slice(1);
    w.out = false;
    w.wait = 0;
  }

  /** How high the feet are: on the floor, or on the escalator of a well. */
  private height(x: number, z: number): number {
    const w = this.wells.find((q) => x < q.x1 && x > q.x0 - 4 && z > q.z0 && z < q.z1);
    return w ? STREET_Y - (w.x1 - x) * FALL : STREET_Y;
  }

  /** Whether there is room to step aside at (`x`, `z`): on the floor, clear of the walls and the wells. */
  private roomy(x: number, z: number): boolean {
    return inRooms(x, z, 0.4) && !this.wells.some((q) => x > q.x0 - 4 && x < q.x1 + 0.1 && z > q.z0 - 0.4 && z < q.z1 + 0.4);
  }

  /** Whether a step to (`x`, `z`) comes too near the player, or someone, and nearer than now. */
  private taken(w: Walker, x: number, z: number, feet: Vector3): boolean {
    const nears = (p: { x: number; z: number }) => { const d = Math.hypot(p.x - x, p.z - z); return d < ROOM && d < Math.hypot(p.x - w.x, p.z - w.z); };
    return (Math.abs(feet.y - this.height(w.x, w.z)) < 1.9 && nears(feet)) || this.walkers.some((o) => o !== w && o.slot < this.n && !o.out && nears(o));
  }

  private step(w: Walker, dt: number, feet: Vector3 | null, count: number): void {
    if (w.wait > 0) {
      w.wait -= dt;
      if (w.wait <= 0 && w.out) {
        this.send(w);
        // Not in through a door the player stands in: a little later, then.
        if (feet && Math.hypot(feet.x - w.x, feet.z - w.z) < 2.5) { w.out = true; w.wait = 1; }
      }
      return;
    }
    const to = w.way[0];
    if (!to) {
      w.out = true;
      w.wait = 2 + this.random() * 6;
      return;
    }
    const dx = to[0] - w.x, dz = to[1] - w.z, d = Math.hypot(dx, dz), go = Math.min(d, w.speed * dt);
    if (d > 1e-3) {
      const [nx, nz] = [w.x + (dx / d) * go, w.z + (dz / d) * go];
      if (feet && !this.roomy(w.x, w.z) && this.taken(w, nx, nz, feet)) {
        // In a doorway they are as good as out: they do not stand there in the way.
        if (w.way.length === 1 && inRooms(w.x, w.z)) w.way = [];
        return;
      }
      w.x = nx;
      w.z = nz;
      const want = Math.atan2(dx, dz), turn = Math.atan2(Math.sin(want - w.yaw), Math.cos(want - w.yaw));
      w.yaw += turn * Math.min(1, dt * 6);
    }
    if (d < 0.5) {
      const [x, z] = w.way.shift()!;
      if (feet && count && x >= 60 && x <= 64 && z > -2 && z < 4) { w.wait = 4 + this.random() * 9; w.yaw = Math.PI / 2; }
    }
  }

  /** @param feet the player's, under the street; null while they are up in the city */
  update(dt: number, hours: number, feet: Vector3 | null): void {
    const awake = !!feet && feet.y > STREET_Y - 9 && feet.x < 130;
    if (awake !== this.awake) {
      this.awake = this.mesh.visible = awake;
      for (const w of this.walkers) {
        if (awake) w.body = this.physics.box({ x: -0.26, y: 0, z: -0.26 }, { x: 0.26, y: 1.7, z: 0.26 });
        else if (w.body) { this.physics.remove(w.body); w.body = null; }
      }
    }
    if (!awake || !feet) return;
    this.clock += dt;
    const n = this.n = about(hours, this.most);
    const here = this.walkers.slice(0, n);
    for (const w of here) this.step(w, dt, feet, n);
    const up = Math.abs(feet.y - STREET_Y) < 1.5;
    const me: Bodied = { x: feet.x, z: feet.z, firm: 1 };
    const standing = here.filter((w) => !w.out && this.height(w.x, w.z) > STREET_Y - 0.2);
    apart(up ? [...standing, me] : standing, (x, z) => this.roomy(x, z));
    for (const w of this.walkers) {
      const gone = w.slot >= n || w.out;
      const y = this.height(w.x, w.z);
      w.body?.setTranslation({ x: w.x, y: gone ? STREET_Y - 60 : y + 0.85, z: w.z });
      if (gone) hideFigure(this.mesh, w.slot);
      else drawFigure(this.mesh, w.slot, { x: w.x, y, z: w.z, yaw: w.yaw, walking: w.wait <= 0 && y > STREET_Y - 0.05 }, this.clock);
    }
    SEATS.forEach(([x, z, yaw], i) => {
      const slot = this.most + i;
      if (i >= Math.ceil((SEATS.length * n) / this.most)) hideFigure(this.mesh, slot);
      else drawFigure(this.mesh, slot, { x, y: STREET_Y, z, yaw, walking: false, seated: true, arm: i % 2 ? 'phone' : undefined }, this.clock);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Where everyone in sight stands, for the scripts that watch them. */
  get standing(): Array<{ x: number; z: number }> {
    return this.walkers.filter((w) => w.slot < this.n && !w.out && w.body && this.height(w.x, w.z) > STREET_Y - 0.2).map(({ x, z }) => ({ x, z }));
  }
}
