// The crowbar and the pistol in the player's hands: how they are held, the blow's way through the air measured 120
// times a second against whoever stands there, and the shot.

import { CatmullRomCurve3, Float32BufferAttribute, Mesh, MeshBasicMaterial, Quaternion, TubeGeometry, Vector3, type Group } from 'three';
import type { Dead } from './dead';
import { Gun } from './gun';
import type { Horde } from './horde';
import { forceOf, pushOf, sweep, type Touch, type V3 } from './impact';
import { reach, turnWorld } from './limb';
import { dressed, type Person } from './person';
import { BAR, lasts, READY, swingAt, THIRD, TIMES, WORTH, type Blow, type Held } from './swing';
import { boxes } from './things';

const UP = new Vector3(0, 1, 0), Q = new Quaternion(), R = new Quaternion(), A = new Vector3(), B = new Vector3();
const STEP = 1 / 120;

function crowbar(): Mesh {
  const path = new CatmullRomCurve3([[0, -0.1, 0], [0, 0.1, 0], [0, 0.42, 0], [0, 0.52, 0.005], [0, 0.575, 0.03], [0, 0.585, 0.075], [0, 0.55, 0.105]].map((p) => new Vector3(...(p as V3))));
  const g = new TubeGeometry(path, 30, 0.0125, 7), n = g.getAttribute('position'), c: number[] = [];
  // Red paint, worn to the iron at the claw.
  for (let i = 0; i < n.count; i++) c.push(...(n.getY(i) > 0.53 ? [0.34, 0.33, 0.32] : [0.36, 0.035, 0.028]));
  return new Mesh(g.setAttribute('color', new Float32BufferAttribute(c, 3)), dressed(new MeshBasicMaterial({ vertexColors: true })));
}

/** No maker's: a slide, a frame, a grip. Points along +z, the hand at the origin. */
function pistol(): Mesh {
  const dark: V3 = [0.03, 0.032, 0.036], grip: V3 = [0.018, 0.018, 0.02];
  return new Mesh(boxes([[0.027, 0.032, 0.185, 0, 0.062, 0.062, dark], [0.024, 0.02, 0.15, 0, 0.037, 0.055, grip], [0.028, 0.105, 0.042, 0, -0.018, -0.008, grip], [0.006, 0.022, 0.045, 0, 0.018, 0.045, dark], [0.005, 0.008, 0.008, 0, 0.082, 0.145, [0.5, 0.5, 0.45]]]), dressed(new MeshBasicMaterial({ vertexColors: true })));
}

export interface Struck { dead: Dead; touch: Touch; tool: 'light' | 'heavy'; phone: boolean; killed: boolean; off: boolean; blow: Blow; third: boolean }

/** What the arms need to know of where they are. */
export interface Place {
  me: Person;
  /** How far one can go from a point the way given before a wall, up to `far`; and what way the wall faces. */
  wall(from: Vector3, way: Vector3, far: number): { d: number; normal: Vector3 } | null;
}

export class Arms {
  readonly bar = crowbar();
  readonly iron = pistol();
  readonly gun = new Gun();
  hasBar = false;
  /** 0 to 1: how far the pistol is up. */
  aim = 0;
  aiming = false;
  /** Where it points, in the world. */
  readonly at = new Vector3();
  /** Seconds into a blow; null when there is none. */
  private t: number | null = null;
  private blow: Blow = 'left';
  private next: Blow = 'left';
  /** The arm held back for a heavy one. */
  private holding = false;
  charge = 0;
  private height = 1.55;
  /** Quick ones in a row, and how long since the last. */
  private row = 0;
  private since = 9;
  /** This one is the third. */
  third = false;
  /** This one is at someone thrown off their guard: nothing takes the edge off it. */
  private sure = false;
  private readonly met = new Set<Dead>();
  private stuck = 0;
  private walled = false;
  private kick = 0;
  /** How ready it is held, 0 to 1. */
  private ready = 0;
  alert = false;
  private readonly hand = new Vector3();

  constructor(group: Group, private readonly place: Place) {
    this.bar.visible = this.iron.visible = false;
    group.add(this.bar, this.iron);
  }

  get busy(): boolean { return this.t !== null; }
  get swinging(): Blow | null { return this.t === null ? null : this.blow; }

  private get after(): Blow { return this.blow === 'left' || this.blow === 'sweep' ? 'right' : 'left'; }
  /** Whether another blow could begin now. */
  get open(): boolean { return this.hasBar && this.aim <= 0.3 && (this.t === null || this.t >= TIMES[this.blow].wind + TIMES[this.blow].cut + 0.06); }

  /** The key goes down: the arm goes back. `height` of what it is meant for; `blow` if it is not one from the side; `at once` with hardly any way back. */
  start(height: number, blow: Blow | null = null, atOnce = false): boolean {
    // A second blow may be asked for while the first ends, and follows from where the arm is.
    if (!this.open) return false;
    // Out of the end of one from the side the next comes back the other way.
    if (this.t !== null) this.next = this.after;
    this.blow = blow ?? this.next;
    this.sure = atOnce;
    this.t = atOnce ? TIMES[this.blow].wind * 0.6 : 0;
    this.row = blow ? 0 : this.since < 0.75 ? this.row + 1 : 1;
    this.third = this.row === 3;
    if (this.third) this.row = 0;
    this.since = 0;
    this.holding = !blow;
    this.charge = 0;
    this.height = height;
    this.stuck = 0;
    this.walled = false;
    this.met.clear();
    return true;
  }

  /** The key comes up: held long enough it comes down from over the head. */
  release(): void { this.holding = false; }

  get heavy(): boolean { return this.blow === 'over' || this.blow === 'leap' || this.blow === 'finish'; }
  /** Off the ground, 0 to 1, in a leap. */
  get hop(): number { const { wind, cut } = TIMES.leap; return this.t === null || this.blow !== 'leap' ? 0 : Math.max(0, Math.sin((Math.PI * Math.max(0, this.t - 0.08)) / (wind + cut - 0.08))) * (this.t < wind + cut ? 1 : 0); }
  /** Too spent for anything but the quick ones. */
  spent = false;

  stop(): void { this.t = null; this.holding = false; this.charge = 0; }

  private held(t: number): Held { return swingAt(this.blow, t, this.height); }

  /** From the body's own frame to the world. */
  private world(p: V3, out: Vector3, asWay = false): Vector3 {
    const { root } = this.place.me, yaw = root.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw);
    out.set(p[0] * cos + p[2] * sin, p[1], -p[0] * sin + p[2] * cos);
    return asWay ? out : out.add(root.position);
  }

  /** The bar's two ends at a moment of the blow. */
  private ends(t: number): [V3, V3] {
    const h = this.held(t);
    this.world(h.hand, A);
    this.world(h.way, B, true).multiplyScalar(BAR).add(A);
    return [[A.x, A.y, A.z], [B.x, B.y, B.z]];
  }

  /** Every frame, before the figure is posed. Returns who was struck, and where the bar met a wall. */
  update(dt: number, horde: Horde | null, tired: boolean): { struck: Struck[]; wall: Vector3 | null; began: boolean } {
    const out = { struck: [] as Struck[], wall: null as Vector3 | null, began: false };
    this.kick *= Math.exp(-dt * 11);
    this.aim += ((this.aiming && this.gun.owned ? 1 : 0) - this.aim) * (1 - Math.exp(-dt * 13));
    this.ready += ((this.alert || this.t !== null ? 1 : 0) - this.ready) * (1 - Math.exp(-dt * 7));
    if (this.t === null) { this.since += dt; return out; }
    this.since = 0;
    const { root } = this.place.me;
    const close = horde ? horde.near(root.position.x, root.position.z, 2.4) : [];
    let left = dt * (tired ? 0.72 : 1);
    while (left > 0 && this.t !== null) {
      const h = Math.min(STEP, left), { wind, cut } = TIMES[this.blow];
      left -= h;
      if (this.stuck > 0) { this.stuck -= h; continue; }
      if (this.holding) {
        this.charge += h;
        // Held on to: it goes over the head instead.
        if (this.charge > 0.2 && this.blow !== 'over' && !this.spent) { this.blow = 'over'; this.third = false; this.row = 0; this.t = Math.min(this.t, 0.1); }
        if (this.t + h >= TIMES[this.blow].wind) { if (this.blow === 'over' && this.charge < 1.6) { this.t = TIMES.over.wind - 1e-4; continue; } }
      }
      const was = this.t;
      this.t += h;
      if (was < wind && this.t >= wind) out.began = true;
      if (this.t >= lasts(this.blow)) { this.next = this.after; this.t = null; break; }
      if (this.t <= wind || was >= wind + cut || this.walled) continue;
      const [a0, b0] = this.ends(Math.max(wind, was)), [a1, b1] = this.ends(Math.min(wind + cut, this.t));
      const span = Math.min(wind + cut, this.t) - Math.max(wind, was);
      if (span <= 1e-6) continue;
      let first: { dead: Dead; touch: Touch } | null = null;
      for (const { dead, caps } of close) {
        if (this.met.has(dead)) continue;
        const touch = sweep(a0, b0, a1, b1, span, caps);
        if (touch && (!first || touch.k < first.touch.k)) first = { dead, touch };
      }
      if (first) {
        const { dead } = first, worth = WORTH[this.blow], third = this.third, tool = this.heavy ? 'heavy' : 'light', touch = this.aimed(first.touch, dead), v = Math.hypot(...touch.v) || 1, way = touch.v.map((c) => c / v) as V3;
        this.met.add(dead);
        const r = horde!.strike(dead, touch.part, touch.at, way, forceOf(tool, touch) * worth.harm * (third ? THIRD.harm : 1) * (this.sure ? 1.5 : 1), pushOf(tool, touch) * worth.push * (third ? THIRD.push : 1), tool, this.blow === 'finish' ? 'finish' : 'bar');
        out.struck.push({ dead, touch, tool, phone: r.phone, killed: r.dead, off: r.off !== null, blow: this.blow, third });
        // Through what gives, stopped by what does not.
        if (!r.off && this.blow !== 'sweep') { this.stuck = tool === 'heavy' ? 0.11 : 0.075; this.t = Math.max(this.t, wind + cut * 0.72); if (!r.dead) this.walled = true; }
        continue;
      }
      A.set(...a1);
      B.set(...b1).sub(A);
      const long = B.length();
      const wall = this.place.wall(A, B.divideScalar(long), long);
      if (wall) {
        out.wall = A.clone().addScaledVector(B, wall.d);
        this.walled = true;
        this.stuck = 0.09;
        this.t = wind + cut;
      }
    }
    return out;
  }

  /** The end of one who lies there is meant for the head, whatever of it the point meets first. */
  private aimed(touch: Touch, dead: Dead): Touch { return this.blow === 'finish' && dead.doll && dead.wounds.has('head') ? { ...touch, part: 'head', square: 1 } : touch; }

  shoot(): boolean {
    if (this.aim < 0.75 || !this.gun.fire()) return false;
    this.kick = 1;
    return true;
  }

  /** The end of the barrel. */
  muzzle(out: Vector3): Vector3 { this.iron.updateWorldMatrix(true, false); return out.set(0, 0.062, 0.16).applyMatrix4(this.iron.matrixWorld); }

  /** Over the clips: the arms where the weapon is. */
  pose(): void {
    const { me } = this.place, { bones, root } = me;
    const show = root.visible;
    this.bar.visible = show && this.hasBar;
    this.iron.visible = show && this.aim > 0.12;
    if (!show || (!this.hasBar && this.aim < 0.02)) return;
    root.updateWorldMatrix(true, true);
    const arm = (s: 'l' | 'r', to: Vector3) => reach(bones.get(`upperarm_${s}`)!, bones.get(`lowerarm_${s}`)!, bones.get(`hand_${s}`)!, to);
    const twist = (angle: number, stoop: number) => {
      root.getWorldQuaternion(R);
      for (const name of ['spine_01', 'spine_02', 'spine_03']) { turnWorld(bones.get(name)!, Q.setFromAxisAngle(UP, angle / 3)); if (stoop) turnWorld(bones.get(name)!, Q.setFromAxisAngle(A.set(1, 0, 0).applyQuaternion(R), stoop * 0.28)); }
    };
    if (this.aim > 0.02) {
      // Both hands on it, straight at what is aimed at, a little lower while it is loaded.
      const load = this.gun.loading > 0 ? Math.sin(Math.min(1, (1.5 - this.gun.loading) / 1.5) * Math.PI) : 0;
      const eye = A.copy(root.position).setY(root.position.y + 1.5), way = B.copy(this.at).sub(eye).normalize().clone();
      const right = bones.get('hand_r')!.getWorldPosition(new Vector3()), side = new Vector3(-way.z, 0, way.x).normalize();
      const to = eye.clone().addScaledVector(way, 0.5 - this.kick * 0.07).addScaledVector(side, 0.075);
      to.y += this.kick * 0.05 - load * 0.16;
      right.lerp(to, this.aim);
      twist(-0.25 * this.aim, 0);
      arm('r', right);
      const up = way.clone();
      up.y += this.kick * 0.3 - load * 0.5;
      this.iron.position.copy(bones.get('hand_r')!.getWorldPosition(new Vector3())).addScaledVector(way, 0.07);
      this.iron.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), up.normalize());
      const left = bones.get('hand_l')!.getWorldPosition(new Vector3());
      arm('l', left.lerp(this.iron.position.clone().addScaledVector(side, -0.035).setY(this.iron.position.y - 0.035 - load * 0.12), this.aim));
    }
    if (!this.hasBar) return;
    if (this.aim > 0.3) {
      // Across the back meanwhile.
      const chest = bones.get('spine_03')!;
      chest.getWorldPosition(this.bar.position);
      root.getWorldQuaternion(R);
      this.bar.position.add(A.set(0.12, -0.28, -0.3).applyQuaternion(R));
      this.bar.quaternion.setFromUnitVectors(UP, A.set(-0.5, 1, 0).normalize().applyQuaternion(R));
      return;
    }
    const h = this.t !== null ? this.held(this.t) : READY, k = this.t !== null ? 1 : this.ready;
    const hand = bones.get('hand_r')!;
    if (k > 0.02) {
      if (h.stoop * k > 0.02) this.crouch(h.stoop * k);
      twist(h.twist * k, h.stoop * k);
      const now = hand.getWorldPosition(new Vector3());
      arm('r', now.lerp(this.world(h.hand, this.hand), k));
    }
    // Hanging from the hand when nothing is near, pointing ahead and down.
    hand.getWorldPosition(this.hand);
    const way = this.world(h.way, new Vector3(), true).multiplyScalar(k).add(this.world([-0.08, -0.55, 0.8], A, true).multiplyScalar(1 - k)).normalize();
    this.bar.quaternion.setFromUnitVectors(UP, way);
    // The claw turned the way it goes.
    const both = this.t !== null && (this.heavy || this.blow === 'stab'), side = both ? 0 : this.next === 'left' ? 1 : -1;
    this.bar.quaternion.multiply(Q.setFromAxisAngle(UP, root.rotation.y + side * 1.2));
    this.bar.position.copy(this.hand).addScaledVector(way, 0.05);
    if (both && this.t !== null) {
      const left = bones.get('hand_l')!.getWorldPosition(new Vector3());
      arm('l', left.lerp(A.copy(this.bar.position).addScaledVector(way, 0.09), Math.min(1, this.t / 0.16) * (this.t > 0.7 ? Math.max(0, 1 - (this.t - 0.7) / 0.25) : 1)));
    }
  }

  /** Down at the knees, the feet where they are. */
  private crouch(k: number): void {
    const { bones } = this.place.me, pelvis = bones.get('pelvis')!;
    const feet = (['l', 'r'] as const).map((s) => ({ s, at: bones.get(`foot_${s}`)!.getWorldPosition(new Vector3()) }));
    pelvis.getWorldPosition(A);
    A.y -= 0.24 * k;
    pelvis.position.copy(pelvis.parent!.worldToLocal(A));
    pelvis.updateWorldMatrix(false, true);
    for (const { s, at } of feet) reach(bones.get(`thigh_${s}`)!, bones.get(`calf_${s}`)!, bones.get(`foot_${s}`)!, at);
  }
}
