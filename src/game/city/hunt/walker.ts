// Someone who finds the way: keeps a path to where they are going over the city's ground (`nav.ts`), walks it corner by
// corner at the speed asked for, and thinks again when the goal moves. Only ever where there is room to stand, so
// nothing can hold them fast. Pure: no three.js.

import type { Pt } from '../geo';
import type { Ground } from './nav';

/** How far the goal may move before the way is thought out again, and how often that may be done, in seconds. */
const MOVED = 2.5, THINK = 0.55;

export class Walker {
  yaw = 0;
  /** How fast they go now. */
  speed = 0;
  private path: Pt[] = [];
  private end: Pt | null = null;
  private wait = 0;
  /** A leg that does not carry: this much of the pace is gone. */
  lame = 0;
  /** No way there was found, the last time it was looked for. */
  lost = false;

  constructor(public ground: Ground, public x: number, public z: number, private readonly shy = 0) {}

  /** Put somewhere, on the nearest spot with room. */
  place(x: number, z: number): void {
    const c = this.ground.nearest(x, z, 20);
    [this.x, this.z] = c < 0 ? [x, z] : this.ground.at(c);
    this.path = [];
    this.end = null;
    this.speed = 0;
  }

  /** The next corner to walk to, for whoever looks where they are going. */
  get next(): Pt | null { return this.path[0] ?? null; }

  /** Stands still, turning to look at something if given. */
  stand(dt: number, look?: Pt): void {
    this.speed += -this.speed * (1 - Math.exp(-dt * 9));
    if (this.speed < 0.05) this.speed = 0;
    else this.step(dt, Math.sin(this.yaw), Math.cos(this.yaw));
    if (look) this.turn(dt, look[0] - this.x, look[1] - this.z, 5);
  }

  /** A step nearer the goal; true once there (within `near` meters). */
  go(dt: number, goal: Pt, speed: number, near = 0.6): boolean {
    this.wait -= dt;
    const left = Math.hypot(goal[0] - this.x, goal[1] - this.z);
    if (left <= near) { this.stand(dt); return true; }
    if (left < 14 && this.ground.clear(this.x, this.z, goal[0], goal[1])) {
      this.path = [goal];
      this.end = goal;
      this.lost = false;
    } else if (this.wait <= 0 && (!this.end || !this.path.length || Math.hypot(goal[0] - this.end[0], goal[1] - this.end[1]) > MOVED)) {
      this.wait = THINK * (1 + Math.min(3, left / 150));
      const way = this.ground.path(this.x, this.z, goal[0], goal[1], this.shy);
      this.lost = !way;
      this.path = way ?? [];
      this.end = goal;
    }
    while (this.path.length && Math.hypot(this.path[0][0] - this.x, this.path[0][1] - this.z) < 0.35) this.path.shift();
    const to = this.path[0];
    if (!to) { this.stand(dt); return !this.lost && left < 2; }
    const dx = to[0] - this.x, dz = to[1] - this.z, d = Math.hypot(dx, dz);
    this.speed += (speed * (1 - this.lame) - this.speed) * (1 - Math.exp(-dt * 5));
    this.turn(dt, dx, dz, 9);
    this.step(Math.min(dt, d / Math.max(0.1, this.speed)), dx / d, dz / d);
    return false;
  }

  private step(dt: number, dx: number, dz: number): void {
    const x = this.x + dx * this.speed * dt, z = this.z + dz * this.speed * dt;
    if (this.ground.open(x, z)) { this.x = x; this.z = z; }
    // Round a corner that sticks out: along the one way or the other.
    else if (this.ground.open(x, this.z)) this.x = x;
    else if (this.ground.open(this.x, z)) this.z = z;
    else {
      const c = this.ground.nearest(this.x, this.z, 3);
      if (c >= 0) { const [a, b] = this.ground.at(c); this.x += (a - this.x) * 0.2; this.z += (b - this.z) * 0.2; }
      this.end = null;
    }
  }

  private turn(dt: number, dx: number, dz: number, rate: number): void {
    const to = Math.atan2(dx, dz);
    this.yaw += Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)) * (1 - Math.exp(-dt * rate));
  }
}
