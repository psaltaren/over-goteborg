// How the electric scooter goes: pure numbers, no three.js. Pull and brake along the way it points, turned by the way
// the rider looks: the stick or A and D turn the look, and the scooter comes round after it, wider the faster it goes.

/** 20 km/h, as the city's own are held to; backing is a push with the foot. */
export const TOP = 20 / 3.6;
/** For a little while, where the story allows it (`Turbo`): twice that. */
export const FAST = 40 / 3.6;
const BACK = 1.1;
const PULL = 3.4, SURGE = 7;
const BRAKE = 8;
const ROLL = 1.3;
/** The walker only climbs a kerb it moves at with some speed: slower than this and the scooter would stand at it for good. */
export const PUSH = 1.8;
/** Radians a second: how fast the look turns with the stick, and how fast the scooter follows it, still and at full speed. */
const TURN = 1.9;
const FOLLOW = { still: 3.4, full: 1.9 };

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** A battery's worth of speed: spent in four seconds, full again in ten, and begun only with some of it there. */
export class Turbo {
  /** What is left, 0 to 1. */
  charge = 1;
  on = false;

  update(dt: number, wanted: boolean): void {
    this.on = wanted && (this.on ? this.charge > 0 : this.charge >= 0.3);
    this.charge = Math.max(0, Math.min(1, this.charge + dt * (this.on ? -1 / 4 : 1 / 10)));
  }
}

export class Scooter {
  /** Meters a second, along `heading` (a yaw: 0 looks along -z). */
  speed = 0;

  constructor(public heading = 0, private readonly turbo: Turbo | null = null) {}

  /**
   * One frame's driving: `forward` and `side` from the keys or the stick (-1 to 1), and the way the rider looks.
   * Returns how much to turn the look by.
   */
  drive(dt: number, forward: number, side: number, yaw: number): number {
    const f = Math.max(-1, Math.min(1, forward)), s = Math.max(-1, Math.min(1, side));
    const surge = !!this.turbo?.on;
    const to = f > 0 ? f * (surge ? FAST : TOP) : f < 0 ? (this.speed > 0.05 ? 0 : f * BACK) : 0;
    const rate = f > 0 && this.speed < to ? (surge ? SURGE : PULL) : f < 0 && this.speed > 0 ? BRAKE : ROLL;
    const step = rate * dt;
    this.speed += Math.max(-step, Math.min(step, to - this.speed));
    const turn = -s * TURN * dt;
    const k = Math.min(1, Math.abs(this.speed) / TOP);
    // It turns only as it rolls, as anything on wheels.
    const most = (FOLLOW.still + (FOLLOW.full - FOLLOW.still) * k) * Math.min(1, Math.abs(this.speed) / 0.8) * dt;
    this.heading = wrap(this.heading + Math.max(-most, Math.min(most, wrap(yaw + turn - this.heading))));
    return turn;
  }

  /** How it moves over the ground now, in meters a second. */
  get velocity(): [number, number] {
    return [-Math.sin(this.heading) * this.speed, -Math.cos(this.heading) * this.speed];
  }

  /**
   * What came of it: `moved` meters a second got through. Into a wall, the speed is gone but for a push (`PUSH`), which
   * is what gets the wheels up a kerb; along a wall, some of it stays.
   */
  met(moved: number): void {
    if (moved < Math.abs(this.speed) - 0.4) this.speed = Math.sign(this.speed) * Math.max(moved, Math.min(Math.abs(this.speed), PUSH));
  }
}
