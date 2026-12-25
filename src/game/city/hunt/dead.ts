// One of the couriers who answered: the figure and its gait, what it can take, and what it does within an arm's length.
// The body is an `Actor`, as everyone else's; this is what is different about being dead.

import { Matrix4, Quaternion, Vector3, type Group } from 'three';
import type { Pt } from '../geo';
import { Actor, type Around } from './actor';
import type { Blow } from './body';
import { Balance, footing, PARTS, Wounds, type Capsule, type Hurt, type Part, type Sway, type Tool, type V3 } from './impact';
import { CALL, KINDS, type Kind } from './kinds';
import { reach, turnWorld } from './limb';
import type { Marks } from './marks';
import type { Ground } from './nav';
import type { Person } from './person';
import type { HuntSounds } from './sounds';
import { Undead } from './undead';

const P = new Vector3(), A = new Vector3(), Q = new Quaternion(), R = new Quaternion(), M = new Matrix4();
/** Seconds the arms go out before the hands close, and how near one has to be. */
export const CLUTCH = { wind: 0.52, reach: 1.12 } as const;

/** Where a cut goes: the joint that is lost, where the piece ends, and how thick it is. */
export const CUTS: Partial<Record<Part, { joint: string; end: string; thick: number }>> = {
  head: { joint: 'head', end: 'head', thick: 0.1 },
  upperarm_l: { joint: 'upperarm_l', end: 'hand_l', thick: 0.05 }, upperarm_r: { joint: 'upperarm_r', end: 'hand_r', thick: 0.05 },
  lowerarm_l: { joint: 'lowerarm_l', end: 'hand_l', thick: 0.045 }, lowerarm_r: { joint: 'lowerarm_r', end: 'hand_r', thick: 0.045 },
  calf_l: { joint: 'calf_l', end: 'foot_l', thick: 0.055 }, calf_r: { joint: 'calf_r', end: 'foot_r', thick: 0.055 },
};

export class Dead extends Actor {
  readonly mind: Undead;
  readonly wounds: Wounds;
  readonly balance: Balance;
  /** Its phone still lit. */
  lit = true;
  /** Done with, and its phone there for whoever walks by. */
  loot = false;
  /** In the water. */
  sunk = false;
  /** A caller's: seconds into looking up to call the others, null when it does not; and until it may again. */
  cry: number | null = null;
  private hoarse = 2.5;
  /** Seconds into reaching for the player; null when it does not. */
  clutch: number | null = null;
  /** Has hold of the player. */
  holding = false;
  /** Seconds since it died for good. */
  over = 0;
  /** Past the edge of the quay and on the way down: nothing there to land on any more. */
  drops = false;
  /** What it turns its head to. */
  look: Pt | null = null;
  private rest = 0;
  private age: number;
  private gaze = 0;
  private arms = 0;
  private went = 0;
  /** The phone and the bag, as they hang from the chest. */
  private readonly hung: { phone: Matrix4; bag: Matrix4 };
  readonly phoneAt = new Matrix4();
  readonly bagAt = new Matrix4();
  /** Where things have come off, each with how thick its stump is. */
  readonly stumps: Array<{ joint: string; r: number }> = [];

  constructor(group: Group, person: Person, ground: Ground, marks: Marks, sounds: HuntSounds, around: Around, at: Pt, random: () => number = Math.random, readonly kind: Kind = 'plain') {
    super(group, person, ground, marks, sounds, around, at[0], at[1], 0);
    const make = KINDS[kind];
    this.wounds = new Wounds(make.takes);
    this.balance = new Balance(make.weight);
    this.mind = new Undead(random);
    this.mind.haste = make.haste;
    if (make.pace) this.mind.own.pace = make.pace * (0.92 + this.mind.own.limp * 0.2);
    if (kind === 'runner') { this.mind.own.limp *= 0.25; this.mind.own.lean = 0.3; }
    person.root.scale.setScalar(make.size);
    this.age = random() * 9;
    person.dead.value = 0.85 + random() * 0.15;
    person.scars.numb = true;
    // Out in it since the morning.
    person.scars.cloth.value.set(0.45 + random() * 0.4, random() * 0.6, random() < 0.5 ? 0.6 : -0.6, random() - 0.5);
    person.face.mood = 'dead';
    person.face.stiff = true;
    person.blood.value = marks.bloody ? 0.12 + random() * 0.22 : 0;
    this.walker.yaw = random() * 6.28;
    person.root.updateWorldMatrix(true, true);
    const chest = person.bones.get('spine_03')!, y = person.root.worldToLocal(chest.getWorldPosition(new Vector3())).y;
    const hang = (yy: number, z: number) => M.copy(chest.matrixWorld).invert().multiply(person.root.matrixWorld).multiply(new Matrix4().makeTranslation(0, yy, z)).clone();
    this.hung = { phone: hang(y - 0.02, 0.165), bag: hang(y + 0.03, -0.13) };
    person.pose = (dt) => this.carry(dt);
  }

  protected override get low(): boolean { return this.wounds.crawls; }
  protected override get drags(): boolean { return this.walker.speed < 2.5; }
  get dead(): boolean { return this.wounds.dead; }
  get crawling(): boolean { return this.person.prone > 0; }
  /** What it weighs against the others. */
  get heft(): number { return Math.max(1, this.balance.weight / 75); }
  /** On its feet, or its arms, and able to do something. */
  get able(): boolean { return !this.dead && !this.helpless && this.reels <= 0; }

  /** Its parts now, as capsules round the bones; as they lie, if it lies. */
  capsules(): Capsule[] {
    const { bones } = this.person, out: Capsule[] = [];
    for (const { part, from, to, r, past } of PARTS) {
      if (!this.wounds.has(part)) continue;
      bones.get(from)!.getWorldPosition(A);
      bones.get(to)!.getWorldPosition(P);
      const d = A.distanceTo(P) || 1, k = past / d;
      out.push({ part, r, a: [A.x, A.y, A.z], b: [P.x + (P.x - A.x) * k, P.y + (P.y - A.y) * k, P.z + (P.z - A.z) * k] });
    }
    return out;
  }

  /** It has learnt to keep its arms before its head, 0 to 1. */
  wary = false;
  private shield = 0;
  /** Only stands there. */
  ghost = false;
  /** Seconds a stump still spurts. */
  bleeds = 0;
  get marksBloody(): boolean { return this.marks.bloody; }
  get phoneShown(): boolean { return this.lit || this.loot; }
  protected override passes(x: number, z: number): boolean { return this.ground.open(x, z) || this.ground.wet(x, z); }
  protected override depth(x: number, z: number): number { return this.around.height(x, z) - (this.drops || this.ground.wet(x, z) ? 4 : 0); }

  phone(out: Vector3): Vector3 { return out.setFromMatrixPosition(this.phoneAt); }

  /** Struck: what gives, whether it keeps its feet. The caller cuts off what came off. */
  hit(part: Part, at: V3, way: V3, force: number, push: number, tool: Tool, phone: boolean): Hurt & { sway: Sway } {
    const { person, walker, marks } = this, p = { x: at[0], y: at[1], z: at[2] }, flat = Math.hypot(way[0], way[2]) || 1, w = { x: way[0] / flat, z: way[2] / flat };
    const hurt = this.wounds.take(part, force, tool, phone);
    // Without the blood nothing comes off: the limb hangs there.
    if (!marks.bloody && hurt.off) { this.wounds.gone.delete(hurt.off); if (hurt.off.startsWith('calf')) this.wounds.lame.add(hurt.off); hurt.off = null; }
    this.mind.shaken();
    this.clutch = null;
    this.hush();
    this.wounded = true;
    marks.spray(p.x, p.y, p.z, w, Math.round(8 + Math.min(26, force * 0.2)), 1.4 + Math.min(3, force * 0.015));
    if (marks.bloody) person.blood.value = Math.min(0.7, person.blood.value + 0.05);
    if (this.doll) { this.doll.jolt(p, { x: way[0] * push * 0.09, y: Math.max(0.3, way[1] * push * 0.05), z: way[2] * push * 0.09 }); return { ...hurt, sway: 'falls' }; }
    person.flex.knock(part, p, { x: way[0], y: way[1], z: way[2] }, push);
    // Which feet are on the ground, and where they are under it.
    const root = person.root.position, feet: Array<[number, number]> = [];
    for (const f of ['foot_l', 'foot_r']) { person.bones.get(f)!.getWorldPosition(P); if (P.y < this.y + 0.17) feet.push([P.x - root.x, P.z - root.z]); }
    let sway = this.crawling ? 'stands' as Sway : this.balance.push(push, p.y - this.y, footing(w.x, w.z, feet));
    if (hurt.dead || hurt.lame) sway = 'falls';
    // Half a step back is one too many with the water behind it.
    const back = sway === 'staggers' ? 1.1 : sway === 'sways' ? 0.6 : 0, edge = back > 0 && this.ground.wet(walker.x + w.x * back, walker.z + w.z * back);
    if (edge) sway = 'falls';
    if (sway === 'falls') {
      this.holding = false;
      const k = Math.max(edge ? 2 : 0, Math.min(3.4, (push / 18) * Math.min(1.1, 75 / this.balance.weight))), going = walker.speed;
      this.fall({ x: w.x * k + Math.sin(walker.yaw) * going * 0.7, y: 0.5 + k * 0.25, z: w.z * k + Math.cos(walker.yaw) * going * 0.7, damage: 0, low: false }, p);
    } else if (sway !== 'stands') {
      this.holding = false;
      this.reels = Math.max(this.reels, sway === 'staggers' ? 0.85 : 0.42);
      walker.speed = 0;
      const step = sway === 'staggers' ? 0.42 : 0.16, x = walker.x + w.x * step, z = walker.z + w.z * step;
      if (this.ground.open(x, z)) { this.slide.x += w.x * step; this.slide.z += w.z * step; }
    }
    return { ...hurt, sway };
  }
  /** Still to be given way to, after a blow: over a few frames, not at once. */
  private readonly slide = { x: 0, z: 0 };

  /** Down, and up again after a while unless it is over. */
  fall(b: Blow, at?: { x: number; y: number; z: number }): void {
    this.clutch = null;
    this.holding = false;
    this.balance.left = 1;
    super.strike(b, this.dead ? Infinity : 1.4 + (this.wounds.crawls ? 0 : 1.2), at);
  }

  /** Run over: the wheels do not ask. */
  override strike(b: Blow, lies = 6, at?: { x: number; y: number; z: number }): void {
    if (this.doll) return;
    if (Math.hypot(b.x, b.z) > 6 || lies === Infinity) this.wounds.dead = true;
    else if (b.low && Math.hypot(b.x, b.z) > 3.4) this.wounds.lame.add(this.mind.own.leg === 'l' ? 'calf_l' : 'calf_r');
    this.clutch = null;
    this.holding = false;
    super.strike(b, this.dead ? Infinity : 2.2, at);
  }

  private hush(): void { if (this.cry !== null) this.hoarse = 5; this.cry = null; }
  /** A caller's own part: true the moment it calls. */
  calls(dt: number, far: number, sight: boolean): boolean {
    if (this.kind !== 'caller') return false;
    if (!this.able || this.mind.mood !== 'hunts') { this.hush(); return false; }
    if (this.cry !== null) { this.cry += dt; if (this.cry < CALL.wind) return false; this.cry = null; this.hoarse = CALL.rest; return true; }
    this.hoarse -= dt;
    if (this.hoarse <= 0 && sight && far < 24) this.cry = 0;
    return false;
  }

  /** What it does within reach: 'grab' the moment the hands close on the player. */
  attack(dt: number, far: number, turn: boolean): 'grab' | 'wind' | null {
    this.rest = Math.max(0, this.rest - dt);
    if (!this.able || this.holding || !this.wounds.arms) { this.clutch = null; return null; }
    const near = this.crawling ? CLUTCH.reach + 0.45 : CLUTCH.reach;
    if (this.clutch !== null) {
      this.clutch += dt;
      if (this.clutch < CLUTCH.wind) return null;
      this.clutch = null;
      // One that came running has to get its breath.
      this.rest = (this.kind === 'runner' ? 2.8 : 1.5) + Math.random();
      return far < near ? 'grab' : null;
    }
    if (!turn || this.rest > 0 || far > near + 0.1) return null;
    this.clutch = 0;
    return 'wind';
  }

  /** Every frame, after the mind has said where to go. */
  move(dt: number, to: { to: Pt; speed: number; near: number } | null, player: Pt): void {
    const { walker, mind } = this;
    this.balance.update(dt);
    this.age += dt;
    if (this.dead) this.over += dt;
    const k = 1 - Math.exp(-dt * 9), sx = this.slide.x * k, sz = this.slide.z * k;
    this.slide.x -= sx; this.slide.z -= sz;
    if (this.ground.open(walker.x + sx, walker.z + sz)) { walker.x += sx; walker.z += sz; }
    if (this.doll) return;
    if (!this.able || this.clutch !== null || this.cry !== null || this.holding || !to) { walker.stand(dt, this.clutch !== null || this.cry !== null || this.holding || (this.kind === 'caller' && mind.mood === 'hunts') ? player : undefined); return; }
    // It goes in fits: carried on over one leg, held up over the other.
    this.went += walker.speed * dt;
    const beat = this.crawling ? 0.55 + 0.75 * Math.max(0, Math.sin(this.went * Math.PI * 4)) : 1 + mind.own.limp * 0.55 * Math.sin((this.went / 0.62) * Math.PI + mind.own.beat);
    walker.go(dt, to.to, to.speed * (mind.rushing > 0 ? 1 : beat), to.near);
  }

  /** The pose over the clips: what makes it one of them. */
  private carry(dt: number): void {
    const { person, walker, mind } = this, { root, bones } = person, { own } = mind;
    root.updateWorldMatrix(true, true);
    root.getWorldQuaternion(R);
    const tip = (name: string, x: number, y: number, z: number) => { const a = Math.hypot(x, y, z); if (a > 1e-3) turnWorld(bones.get(name)!, Q.setFromAxisAngle(A.set(x / a, y / a, z / a).applyQuaternion(R), a)); };
    // The head comes round to what it hears before the body does.
    const to = this.look ? Math.atan2(this.look[0] - walker.x, this.look[1] - walker.z) - walker.yaw : 0, side = Math.max(-1.1, Math.min(1.1, Math.atan2(Math.sin(to), Math.cos(to))));
    this.gaze += (side - this.gaze) * (1 - Math.exp(-dt * 3));
    const sway = Math.sin(this.age * 0.9 + own.beat) * 0.06, twitch = Math.max(0, Math.sin(this.age * 1.7 + own.beat * 3) - 0.93) * 3.5;
    if (this.crawling) { this.drag(); tip('neck_01', -0.5, this.gaze * 0.4, 0); tip('head', -0.55, this.gaze * 0.4, own.tilt * 0.5); return; }
    const rush = mind.rushing > 0 ? 1 : 0;
    tip('spine_01', own.lean * 0.6 + rush * 0.2, 0, sway + own.tilt * 0.12);
    tip('spine_03', own.lean * 0.7, this.gaze * 0.25, -sway * 0.6);
    tip('neck_01', -0.12, this.gaze * 0.35, own.tilt * 0.6);
    tip('head', -own.lean * 0.7 + twitch * 0.3, this.gaze * 0.4 + twitch, own.tilt * 0.55);
    if (this.cry !== null) { const up = Math.min(1, this.cry * 4); tip('spine_03', -0.35 * up, 0, 0); tip('neck_01', -0.4 * up, 0, 0); tip('head', -0.45 * up, Math.sin(this.age * 38) * 0.05, 0); }
    // One leg does not bend as it should.
    const bad = bones.get(`calf_${own.leg}`)!, thigh = bones.get(`thigh_${own.leg}`)!, foot = bones.get(`foot_${own.leg}`)!;
    if (walker.speed > 0.1 && !rush) {
      const hip = thigh.getWorldPosition(new Vector3()), end = foot.getWorldPosition(new Vector3()), over = Math.max(0, end.y - this.y - 0.09);
      if (over > 0) reach(thigh, bad, foot, end.setY(end.y - over * own.limp * 1.2));
      tip('pelvis', 0, 0, (own.leg === 'l' ? 1 : -1) * Math.min(0.09, over * 0.5) * (hip.y > 0 ? 1 : 0));
    }
    // The arms: hanging, half out when it has seen someone, and out to grab.
    this.shield += ((this.wary && !this.holding && this.clutch === null && this.reels <= 0 && mind.mood === 'hunts' ? 1 : 0) - this.shield) * (1 - Math.exp(-dt * 5));
    const want = this.holding || this.clutch !== null ? 1 : mind.mood === 'hunts' ? 0.5 + rush * 0.35 + this.shield * 0.5 : mind.mood === 'hears' ? 0.12 : 0;
    this.arms += (want - this.arms) * (1 - Math.exp(-dt * (want > this.arms ? 7 : 3)));
    if (this.arms > 0.03) for (const [s, x, late] of [['l', 0.19, 0], ['r', -0.19, 1.9]] as const) {
      if (!this.wounds.has(`lowerarm_${s}`)) continue;
      const hand = bones.get(`hand_${s}`)!, now = root.worldToLocal(hand.getWorldPosition(new Vector3()));
      const k = this.arms * (s === own.leg && !this.holding && this.clutch === null ? 0.7 : 1), bob = Math.sin(this.age * 2.1 + late + own.beat) * 0.05;
      const far = this.holding ? 0.5 : 0.62;
      reach(bones.get(`upperarm_${s}`)!, bones.get(`lowerarm_${s}`)!, hand, root.localToWorld(now.lerp(A.set(x * (this.holding ? 0.8 : 1 - this.shield * 0.12), 1.3 + bob + this.shield * 0.47, far - this.shield * 0.4).clone(), Math.min(1, k))));
    }
  }

  /** On the arms: a hand is put down ahead and stays where it is while the body is pulled past it. */
  private drag(): void {
    const { bones, root } = this.person, turn = this.went / 0.92;
    for (const [s, x, half] of [['l', 0.27, 0], ['r', -0.27, 0.5]] as const) {
      if (!this.wounds.has(`lowerarm_${s}`)) continue;
      const u = (((turn + half) % 1) + 1) % 1, down = u < 0.5;
      const z = down ? 0.98 - (u / 0.5) * 0.46 : 0.52 + ((u - 0.5) / 0.5) * 0.46, y = down ? 0.05 : 0.05 + Math.sin((u - 0.5) * 2 * Math.PI) * 0.16;
      reach(bones.get(`upperarm_${s}`)!, bones.get(`lowerarm_${s}`)!, bones.get(`hand_${s}`)!, root.localToWorld(new Vector3(x, y, z)));
    }
  }

  /** After it is posed: where what hangs on it is. */
  settle(): void {
    const chest = this.person.bones.get('spine_03')!;
    chest.updateWorldMatrix(true, false);
    this.phoneAt.multiplyMatrices(chest.matrixWorld, this.hung.phone);
    this.bagAt.multiplyMatrices(chest.matrixWorld, this.hung.bag);
  }
}
