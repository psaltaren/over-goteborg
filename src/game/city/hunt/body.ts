// The player's body in the hunt: run over, struck, thrown and hurt, bleeding as he goes, and getting up again or not.

import { Vector3, type PerspectiveCamera } from 'three';
import { STREET_Y } from '../geo';
import { uniforms } from '../evening/light';
import { SELF } from './aid';
import type { Footprint } from '../aside';
import type { Marks } from './marks';
import type { Person } from './person';
import { Ragdoll } from './ragdoll';
import type { HuntSounds } from './sounds';

export interface Blow {
  /** The way it throws, m/s. */
  x: number; y: number; z: number;
  damage: number;
  /** A car takes the legs, a tram the whole body. */
  low: boolean;
}

/** What can be the end of one: told on the way back. */
export type Cause = 'tram' | 'car' | 'crash' | 'bite' | 'fist' | 'shock' | 'fall';

/** Hurt this badly one leaves a trail. */
export const BLEEDS = 72;
/** And for so many seconds after the last wound. */
const FRESH = 26;
/** Killed: seconds until it is said by what, and until one is on the way back. */
export const DEATH = { told: 0.5, over: 1.75 } as const;

export class Body {
  health = 100;
  why: Cause = 'fall';
  private fresh = 0;
  down: Ragdoll | null = null;
  /** Real seconds since the blow. */
  private since = 0;
  private getting = 0;
  private drip = 0;
  private landed = 0;
  /** Where blood was dropped, latest last, for whoever follows it. */
  readonly trail: Array<[number, number]> = [];
  private readonly eye = new Vector3();
  private readonly look = new Vector3();

  constructor(private readonly me: Person, private readonly marks: Marks, private readonly sounds: HuntSounds, private readonly room: { ground(x: number, z: number): number; open(x: number, z: number): boolean; boxes(): Footprint[]; sight(from: Vector3, to: Vector3): number }) {}

  /** How fast time runs: slowly while one flies. */
  get tempo(): number {
    if (!this.down) return 1;
    // Killed there is no use in lying there.
    if (this.dead) return this.since < 0.4 ? 0.3 : 0.9;
    return this.since < 0.9 ? 0.28 : Math.min(1, 0.28 + (this.since - 0.9) * 1.2);
  }

  get dead(): boolean { return this.health <= 0; }
  /** Lying still, or as good as. */
  get still(): boolean { return !!this.down && (this.down.age > 6 || (this.down.age > 1.5 && this.down.speed < 0.6)); }
  /** Killed, and it has been seen. */
  get told(): boolean { return this.dead && !!this.down && this.since > DEATH.told; }
  get over(): boolean { return this.dead && !!this.down && this.since > DEATH.over; }
  get rising(): boolean { return this.getting > 0; }

  /** Loses some health to something; true if it was the last. */
  hurt(much: number, why: Cause): boolean {
    this.health = Math.max(0, this.health - much);
    this.why = why;
    if (much > 0) this.fresh = FRESH;
    return this.health <= 0;
  }

  strike(b: Blow, camera: PerspectiveCamera, why: Cause = b.low ? 'car' : 'tram'): void {
    if (this.down) return;
    const { me, marks, sounds } = this;
    this.hurt(b.damage, why);
    const at = me.root.position, fast = Math.hypot(b.x, b.z) || 1, way = { x: b.x / fast, z: b.z / fast };
    this.down = new Ragdoll(me, b, b.low);
    this.since = this.landed = 0;
    this.eye.copy(camera.position);
    this.look.set(at.x, at.y + 1, at.z);
    this.side = this.seat(at, way, b.low);
    if (b.low) me.scars.lame(Math.min(1, 0.4 + fast * 0.05));
    else if (b.damage > 0 || why === 'fist') me.scars.struck(way.x, way.z, me.root.rotation.y, marks.bloody, 0.4);
    // A tram would run over whoever films it: from the side at once.
    if (!b.low) this.eye.set(at.x, at.y + 1.25, at.z).addScaledVector(this.side, 3.6);
    sounds.play('hit');
    sounds.play(b.low ? 'crash' : 'hit', undefined, 0.8);
    const much = Math.min(1, b.damage / 90);
    marks.spray(at.x, at.y + (b.low ? 0.9 : 1.35), at.z, way, Math.round(30 + 110 * much), 1.6 + fast * 0.35);
    marks.lay('splash', at.x + way.x * 0.4, at.y + 0.4, at.z + way.z * 0.4, 0.3 + 0.35 * much);
    me.blood.value = Math.min(0.72, me.blood.value + 0.16 + 0.34 * much);
  }

  /** While down: the body falls and the camera watches. `real` seconds, whatever time does. */
  fall(dt: number, real: number, camera: PerspectiveCamera): void {
    const d = this.down!;
    this.since += real;
    const hips = d.middleOfHips, was = hips.clone();
    const ground = this.room.ground(hips.x, hips.z);
    d.update(dt, { ground, open: (x, z) => this.room.open(x, z), boxes: this.room.boxes() });
    hips.copy(d.middleOfHips);
    const slid = Math.hypot(hips.x - was.x, hips.z - was.z);
    if (hips.y < ground + 0.45) this.me.scars.lies(dt, uniforms.uWet.value);
    if (hips.y < ground + 0.3) {
      if (!this.landed) { this.sounds.play('fall'); this.sounds.play('splat'); this.marks.lay('splash', hips.x, ground + 0.3, hips.z, 0.42); }
      this.landed += slid;
      // Dragged over the stone it leaves a smear.
      this.drip += slid;
      if (this.drip > 0.45 && slid > 0.004) {
        this.drip = 0;
        this.marks.lay('smear', hips.x, ground + 0.3, hips.z, 0.2 + Math.random() * 0.12, Math.atan2(hips.x - was.x, hips.z - was.z) + (Math.random() - 0.5) * 0.2, 0.42);
      }
    }
    if (d.age > 1.2 && d.speed < 1.2 && !this.pooled) { this.pooled = true; this.marks.lay('pool', d.points[4].x, ground + 0.3, d.points[4].z, this.dead ? 0.62 : 0.3); }
    // Low and to the side, as someone standing there would have seen it.
    const to = this.look.lerp(hips, 1 - Math.exp(-real * 7));
    const { side } = this;
    const want = new Vector3(to.x + side.x * 3.4, ground + 1.25, to.z + side.z * 3.4);
    const from = new Vector3(to.x, ground + 0.6, to.z);
    const free = this.room.sight(from, want);
    if (free < 1) want.lerpVectors(from, want, Math.max(0.2, free - 0.06));
    this.eye.lerp(want, 1 - Math.exp(-real * 2.6));
    camera.position.copy(this.eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(to.x, Math.max(ground + 0.3, to.y), to.z);
  }
  private pooled = false;
  private side = new Vector3(1, 0, 0);

  /** Where to watch from: the way off, of twelve, with the freest sight, out of what comes and rather a little ahead of it. */
  private seat(at: Vector3, way: { x: number; z: number }, near: boolean): Vector3 {
    let best = new Vector3(-way.z, 0, way.x), most = -Infinity;
    const from = new Vector3(at.x, at.y + 1.1, at.z), to = new Vector3();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
      to.set(at.x + x * 4, at.y + 1.25, at.z + z * 4);
      const ahead = x * way.x + z * way.z;
      const here = Math.max(0, x * (this.eye.x - at.x) + z * (this.eye.z - at.z)) * 0.12;
      const score = Math.min(1, this.room.sight(from, to)) * 2 - Math.abs(ahead - 0.45) * 1.4 + (near ? here : 0);
      if (score > most) { most = score; best = new Vector3(x, 0, z); }
    }
    return best;
  }

  /** Up again where one lies, or put somewhere else first (`move` does it, and turns the figure). */
  rise(seconds: number, move: () => void): void {
    this.me.rise(seconds, move);
    this.down = null;
    this.pooled = false;
    this.getting = seconds * 0.75;
  }

  /** On one's feet: what is worst heals by itself, the rest takes a dressing; dripping for a while after a wound. */
  walk(dt: number, moved: number): void {
    this.getting = Math.max(0, this.getting - dt);
    if (this.health < SELF) this.health = Math.min(SELF, this.health + dt * 1.6);
    this.fresh = Math.max(0, this.fresh - dt);
    this.me.blood.value = Math.max(0, this.me.blood.value - dt * 0.0016);
    if (this.health >= BLEEDS || this.fresh <= 0) return;
    this.drip += moved;
    if (this.drip < 1.6 + this.health * 0.035) return;
    this.drip = 0;
    const p = this.me.root.position;
    this.trail.push([p.x, p.z]);
    if (this.trail.length > 60) this.trail.shift();
    this.marks.lay('splash', p.x + (Math.random() - 0.5) * 0.4, Math.max(p.y, STREET_Y) + 0.3, p.z + (Math.random() - 0.5) * 0.4, 0.06 + Math.random() * 0.1);
  }
}
