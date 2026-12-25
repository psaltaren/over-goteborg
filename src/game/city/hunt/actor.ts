// Someone in the city besides the player: a figure that finds its way, can be run over, bleeds, lies there, and may get
// up again.

import { Vector3, type Group } from 'three';
import type { Marks, Follower } from './marks';
import { TAKES, type Punch } from './fists';
import type { Ground } from './nav';
import type { Person } from './person';
import { Ragdoll, type Surroundings } from './ragdoll';
import type { Blow } from './body';
import { CAR, type Car } from './traffic';
import type { V3 } from './impact';
import { Fighter, GRIT } from './fight';
import type { HuntSounds } from './sounds';
import { Walker } from './walker';
import { uniforms } from '../evening/light';

export interface Around { height(x: number, z: number): number; boxes(): Surroundings['boxes'] }

/** Seconds on the ground for whoever is beaten down or run over: out of it for the rest of the evening, though breathing. */
export const OUT = 3600;

export class Actor {
  readonly walker: Walker;
  doll: Ragdoll | null = null;
  /** Seconds left on the ground once lying still; Infinity stays there. */
  lies = 6;
  wounded = false;
  /** What they take, and whether they strike back. */
  fighter = new Fighter(GRIT.passer);
  /** Under a roof: nothing rains on them. */
  roofed = false;
  /** Seconds they stagger, and go nowhere. */
  reels = 0;
  y: number;
  protected readonly shade: Follower;
  private drip = 0;
  private pooled = false;
  private steps = 0;
  /** On the belly once they get up. */
  protected get low(): boolean { return false; }
  /** The feet are not lifted as they go. */
  protected get drags(): boolean { return this.person.scars.limp.much > 0.4 && this.walker.speed < 2; }

  constructor(group: Group, readonly person: Person, public ground: Ground, protected readonly marks: Marks, protected readonly sounds: HuntSounds, protected readonly around: Around, x: number, z: number, shy = 0) {
    this.walker = new Walker(ground, x, z, shy);
    this.y = around.height(x, z);
    this.shade = marks.follow('shade');
    group.add(person.root);
    this.place(x, z);
  }

  place(x: number, z: number): void {
    this.walker.place(x, z);
    this.doll = null;
    this.person.free();
    this.y = this.around.height(this.walker.x, this.walker.z);
    this.person.root.position.set(this.walker.x, this.y, this.walker.z);
  }

  strike(b: Blow, lies = 6, at?: { x: number; y: number; z: number }): void {
    const { marks, person, walker } = this;
    if (this.doll) return;
    this.lies = lies;
    this.pooled = false;
    this.fighter.calm();
    person.fists.stop();
    person.held?.drop({ x: b.x * 0.4, z: b.z * 0.4 });
    person.face.at = null;
    person.face.feel('pain', 1.4);
    if (b.damage > 0) this.wounded = true;
    person.root.updateWorldMatrix(true, true);
    this.doll = new Ragdoll(person, b, b.low, at);
    const fast = Math.hypot(b.x, b.z) || 1, way = { x: b.x / fast, z: b.z / fast }, much = Math.min(1, b.damage / 90);
    this.sounds.play('hit', { x: walker.x, y: this.y + 1, z: walker.z });
    // A car takes the legs.
    if (b.low && fast > 3) person.scars.lame(Math.min(1, 0.45 + fast * 0.05));
    if (at && !b.low && b.damage > 0) person.scars.struck(way.x, way.z, walker.yaw, marks.bloody, 0.5);
    // Only knocked over: nothing bleeds.
    if (b.damage <= 0) { this.pooled = true; return; }
    marks.spray(walker.x, this.y + 1.1, walker.z, way, Math.round(20 + 70 * much + Math.min(40, fast * 2.5)), 1.5 + fast * 0.36);
    marks.lay('splash', walker.x + way.x * 0.4, this.y + 0.4, walker.z + way.z * 0.4, 0.25 + 0.3 * much + Math.min(0.35, fast * 0.018));
    if (marks.bloody) person.blood.value = Math.min(0.72, person.blood.value + 0.2 + 0.3 * much);
  }

  /** Carried back by a blow, m/s: it dies out as the feet catch up. */
  private readonly back = { x: 0, z: 0 };

  /** Knocked back a step, `hard` enough to bleed or not; by a fist it takes where the fist did. */
  stagger(way: { x: number; z: number }, seconds: number, hard: boolean, punch?: Punch): void {
    const { marks, person, walker } = this;
    if (this.doll) return;
    this.reels = Math.max(this.reels, seconds);
    person.held?.drop(way);
    person.face.feel('pain', Math.max(0.7, seconds));
    walker.speed = 0;
    // Whoever takes it without stopping gives next to no ground.
    const back = seconds === 0 ? 0.3 : hard ? 2.3 : 1.7;
    this.back.x = way.x * back;
    this.back.z = way.z * back;
    if (punch) this.take(way, punch);
    else {
      // The clip for the step back, and the body itself for where it took.
      person.play('hit', false, hard ? 1 : 1.5);
      this.push(way, hard ? 22 : 14);
    }
    if (!hard) return;
    this.wounded = true;
    marks.spray(walker.x, this.y + 1.5, walker.z, way, punch ? 9 : 18, 2);
    if (marks.bloody) person.blood.value = Math.min(0.6, person.blood.value + (punch ? 0.025 : 0.09));
  }

  /** The head thrown round, or the air knocked out: and then the arms come up. */
  private take(way: { x: number; z: number }, punch: Punch): void {
    const { person } = this, { part, side, push } = TAKES[punch], at = person.bones.get(part === 'head' ? 'head' : 'spine_02')!.getWorldPosition(new Vector3());
    const x = way.x + way.z * side, z = way.z - way.x * side, d = Math.hypot(x, z) || 1;
    person.flex.knock(part, { x: at.x, y: at.y + 0.08, z: at.z }, { x: x / d, y: 0, z: z / d }, push);
    if (part === 'head') person.scars.struck(x / d, z / d, this.walker.yaw, this.marks.bloody, punch === 'jab' ? 0.3 : 0.5);
    if (part === 'head') person.fists.cover(0.55); else person.fists.raise(0.8);
  }

  /** Pushed about the chest along `way`: the body gives, and that is all. */
  push(way: { x: number; z: number }, newtonSeconds: number): void {
    const at: V3 = [this.walker.x, this.y + 1.3, this.walker.z];
    this.person.flex.knock('chest', { x: at[0], y: at[1], z: at[2] }, { x: way.x, y: 0, z: way.z }, newtonSeconds);
  }

  /** Seconds until a wheel is felt again. */
  private rolled = 0;
  /** What a car's wheels do to one who lies there; null if none of them goes over. */
  wheels(car: Car): { head: boolean; side: number; front: number } | null {
    const { doll: d, marks } = this;
    if (!d || this.rolled > 0 || Math.abs(car.speed) < 1 || d.age < 0.25) return null;
    const h = d.middleOfHips, f = car.foot;
    if (Math.abs(h.x - f.x) + Math.abs(h.z - f.z) > 5.5) return null;
    const ground = this.around.height(h.x, h.z), got = d.crush(f, car.speed, ground, CAR.axle, 0.8);
    if (!got) return null;
    this.rolled = Math.min(0.5, 1.3 / Math.abs(car.speed));
    const way = { x: f.dx * Math.sign(car.speed), z: f.dz * Math.sign(car.speed) };
    this.wounded = true;
    this.sounds.play('crunch', h);
    marks.spray(h.x, ground + 0.2, h.z, way, 26, 1.6 + Math.min(4, Math.abs(car.speed) * 0.25));
    marks.lay('splash', h.x + way.x * 0.3, ground + 0.3, h.z + way.z * 0.3, 0.5);
    if (marks.bloody) this.person.blood.value = Math.min(0.8, this.person.blood.value + 0.12);
    if (Math.abs(car.speed) > 2.5) this.lies = Math.max(this.lies, 14);
    return got;
  }

  /** Where one who lies there can be thrown, and how far down it goes there. */
  protected passes(x: number, z: number): boolean { return this.ground.open(x, z); }
  protected depth(x: number, z: number): number { return this.around.height(x, z); }

  /** After the walker has moved (or while it lies there). `far` ones are not posed. */
  update(dt: number, visible: boolean): void {
    const { person, walker, marks } = this;
    person.root.visible = visible;
    person.scars.update(dt, person.held?.sheltered || this.roofed ? 0 : uniforms.uWet.value);
    this.rolled = Math.max(0, this.rolled - dt);
    if (this.doll) {
      if (person.dead.value === 0) person.face.mood = this.lies === Infinity || this.doll.age > 1.4 ? 'out' : 'pain';
      person.face.update(dt);
      const d = this.doll, hips = d.middleOfHips, ground = this.depth(hips.x, hips.z);
      d.update(dt, { ground, open: (x, z) => this.passes(x, z), boxes: this.around.boxes() });
      const h = d.middleOfHips, slid = Math.hypot(h.x - hips.x, h.z - hips.z);
      this.drip += slid;
      if (this.wounded && h.y < ground + 0.3 && this.drip > 0.5) { this.drip = 0; marks.lay('smear', h.x, ground + 0.3, h.z, 0.2 + Math.random() * 0.1, Math.atan2(h.x - hips.x, h.z - hips.z), 0.4); }
      if (h.y < ground + 0.45) person.scars.lies(dt, this.roofed ? 0 : uniforms.uWet.value);
      if (d.age > 1 && d.speed < 1.2) {
        if (!this.pooled) { this.pooled = true; marks.lay('pool', d.points[4].x, ground + 0.3, d.points[4].z, this.lies === Infinity ? 0.7 : 0.35); this.sounds.play('fall', h); }
        this.lies -= dt;
      }
      this.shade.set(h.x, ground, h.z, 0.7, 0.7, 0, visible ? 0.5 : 0);
      if (visible) person.cast(dt, marks.lamp(h.x, h.z), ground);
      if (this.lies <= 0 && (d.speed < 1 || d.age > 12)) {
        this.last = d;
        this.doll = null;
        person.rise(1.4, () => {
          walker.place(h.x, h.z);
          this.y = this.around.height(walker.x, walker.z);
          person.root.position.set(walker.x, this.y, walker.z);
          if (this.low) walker.yaw = this.lying();
          person.lay(this.low ? 1 : 0);
          person.root.rotation.y = walker.yaw;
        });
        this.getting = 1.2;
        if (person.dead.value === 0) person.face.mood = 'worried';
      }
      return;
    }
    this.getting = Math.max(0, this.getting - dt);
    this.reels = Math.max(0, this.reels - dt);
    const { back } = this, bx = walker.x + back.x * dt, bz = walker.z + back.z * dt, fast = Math.hypot(back.x, back.z);
    if (fast > 0.05 && this.ground.open(bx, bz)) { walker.x = bx; walker.z = bz; }
    back.x *= Math.exp(-dt * 6);
    back.z *= Math.exp(-dt * 6);
    const y = this.around.height(walker.x, walker.z);
    this.y += (y - this.y) * (1 - Math.exp(-dt * 14));
    person.root.position.set(walker.x, this.y, walker.z);
    person.root.rotation.y = walker.yaw;
    this.shade.set(walker.x, this.y, walker.z, 0.42, 0.42, 0, visible ? 0.6 : 0);
    if (visible) { person.update(dt, walker.speed + (fast > 0.05 ? back.x * Math.sin(walker.yaw) + back.z * Math.cos(walker.yaw) : 0)); person.cast(dt, marks.lamp(walker.x, walker.z), this.y); }
    this.steps += walker.speed * dt;
    if (this.steps > (walker.speed > 4 ? 1.5 : 0.75)) {
      this.steps = 0;
      this.sounds.play(this.drags ? 'drag' : 'step', { x: walker.x, y: this.y, z: walker.z }, walker.speed > 4 ? 1.5 : walker.speed > 2.5 ? 0.8 : this.drags ? 0.8 : 0.4);
    }
    if (!this.wounded) return;
    this.drip += walker.speed * dt;
    if (this.drip > 2.6) {
      this.drip = 0;
      marks.lay('splash', walker.x + (Math.random() - 0.5) * 0.4, this.y + 0.3, walker.z + (Math.random() - 0.5) * 0.4, 0.05 + Math.random() * 0.09);
    }
  }
  /** Which way the head lies from the hips. */
  private lying(): number {
    const d = this.last;
    return d ? Math.atan2(d.points[4].x - d.middleOfHips.x, d.points[4].z - d.middleOfHips.z) : this.walker.yaw;
  }
  private last: Ragdoll | null = null;
  protected getting = 0;
  /** Down, and not getting up again. */
  get beaten(): boolean { return this.doll !== null && this.lies > OUT / 2; }
  /** Down, or not yet on their feet. */
  get helpless(): boolean { return this.doll !== null || this.getting > 0; }

  /** Not there at all: neither the figure nor what it throws on the ground. */
  hide(): void {
    this.person.root.visible = false;
    this.shade.set(this.walker.x, this.y, this.walker.z, 0, 0, 0, 0);
  }

  distance(p: Vector3): number {
    const at = this.doll ? this.doll.middleOfHips : this.person.root.position;
    return Math.hypot(at.x - p.x, at.z - p.z);
  }

  remove(): void { this.shade.remove(); this.person.dispose(); }
}
