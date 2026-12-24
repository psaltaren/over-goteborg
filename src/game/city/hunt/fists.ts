// Fists, and the baton: where the hand that strikes is at every moment of a blow, the trunk behind it, and the other
// hand kept before the chin. It goes for a place on whoever is meant, and has landed only if it got there.

import { Quaternion, Vector3, type Object3D } from 'three';
import type { V3 } from './impact';
import { reach, turnWorld } from './limb';

export type Punch = 'jab' | 'cross' | 'hook' | 'body' | 'baton';
/** Seconds: the arm back, the blow itself, and back to the guard. */
export const FIST: Record<Punch, { wind: number; cut: number; rest: number; hand: 'l' | 'r' }> = {
  jab: { wind: 0.06, cut: 0.1, rest: 0.2, hand: 'l' }, cross: { wind: 0.1, cut: 0.11, rest: 0.26, hand: 'r' }, hook: { wind: 0.12, cut: 0.13, rest: 0.28, hand: 'l' },
  body: { wind: 0.11, cut: 0.11, rest: 0.26, hand: 'r' }, baton: { wind: 0.24, cut: 0.14, rest: 0.34, hand: 'r' },
};
/** One after the other, as long as they follow closely. */
export const ROW: Punch[] = ['jab', 'cross', 'hook', 'cross'];
/** Where each takes, and which way it turns whoever it hits (1 from their right to their left as the striker sees it). */
export const TAKES: Record<Punch, { part: 'head' | 'belly'; side: number; push: number }> = {
  jab: { part: 'head', side: 0.1, push: 13 }, cross: { part: 'head', side: 0.45, push: 22 }, hook: { part: 'head', side: -1.3, push: 22 }, body: { part: 'belly', side: 0.2, push: 24 }, baton: { part: 'head', side: 0.6, push: 20 },
};
/** The fist stops this far from the middle of what it hits, and this much farther off it has missed. */
const SKIN = 0.1, MISS = 0.24;
/** The baton does the same from the hand's end, and points this way in its own frame (`things.ts`). */
const LONG = 0.4, ALONG = new Vector3(0, -Math.sin(0.35), Math.cos(0.35));

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const soft = (k: number) => k * k * (3 - 2 * k);

export interface Thrown { hand: V3; twist: number; stoop: number }

/** The hands at rest in a fight, in the body's own frame (+z ahead, +x to the left), for a head at `tall`. */
export const guardAt = (hand: 'l' | 'r', tall: number): V3 => (hand === 'l' ? [0.1, tall - 0.15, 0.29] : [-0.09, tall - 0.18, 0.2]);

/** The striking hand `t` seconds into a blow at `to`. Pure. */
export function fistAt(punch: Punch, t: number, tall: number, to: V3): Thrown {
  const { wind, cut, rest, hand } = FIST[punch], s = hand === 'l' ? 1 : -1, from = guardAt(hand, tall);
  const back: V3 = punch === 'hook' ? [0.38, tall - 0.12, 0.14] : punch === 'body' ? [-0.24, tall - 0.42, 0.06] : punch === 'baton' ? [-0.3, tall + 0.12, -0.04] : [s * 0.17, tall - 0.14, punch === 'jab' ? 0.2 : 0.08];
  // Positive turns the right shoulder forward.
  const turn = punch === 'jab' ? 0.35 : punch === 'hook' ? 0.75 : punch === 'baton' ? 0.7 : 0.65, low = punch === 'body' ? 1 : 0;
  if (t < wind) { const k = soft(t / wind); return { hand: from.map((v, i) => mix(v, back[i], k)) as V3, twist: s * turn * 0.55 * k, stoop: low * 0.7 * k }; }
  if (t < wind + cut) {
    const k = ((t - wind) / cut) ** 1.4, at = back.map((v, i) => mix(v, to[i], k)) as V3, bow = Math.sin(k * Math.PI);
    // The hook comes round, the baton over; the others straight.
    if (punch === 'hook') { at[0] += bow * 0.14; at[2] += bow * 0.12; }
    if (punch === 'baton') { at[1] += bow * 0.2; at[2] += bow * 0.1; }
    return { hand: at, twist: s * turn * mix(0.55, -1, k), stoop: mix(low * 0.7, low + 0.18, k) };
  }
  const k = soft(Math.min(1, (t - wind - cut) / rest));
  return { hand: to.map((v, i) => mix(v, from[i], k)) as V3, twist: -s * turn * (1 - k), stoop: (low + 0.18) * (1 - k) };
}

const UP = new Vector3(0, 1, 0), A = new Vector3(), B = new Vector3(), Q = new Quaternion(), R = new Quaternion();

export class Fists {
  private t: number | null = null;
  punch: Punch = 'jab';
  private rate = 1;
  private at: (() => Vector3) | null = null;
  private done: ((hit: boolean) => void) | null = null;
  private readonly to = new Vector3();
  private met = false;
  private keeps = 0;
  private hides = 0;
  /** How far the hands are up, 0 to 1. */
  up = 0;
  private hidden = 0;
  private row = 0;
  private since = 9;

  constructor(private readonly root: Object3D, private readonly bones: Map<string, Object3D>) {}

  get busy(): boolean { return this.t !== null; }
  /** Whether the blow is still on its way. */
  get coming(): boolean { return this.t !== null && !this.met; }
  /** Whether another could follow now. */
  get open(): boolean { const f = FIST[this.punch]; return this.t === null || this.t > f.wind + f.cut + f.rest * 0.3; }

  /** The next in a row. */
  next(): Punch { this.row = this.since < 0.6 || this.t !== null ? this.row + 1 : 0; return ROW[this.row % ROW.length]; }

  /** Strikes at a place that may move; `lands` seconds from now, if not as fast as it goes. Tells whether it got there. */
  start(punch: Punch, at: (() => Vector3) | null, done: ((hit: boolean) => void) | null = null, lands?: number): void {
    const { wind, cut } = FIST[punch];
    Object.assign(this, { punch, at, done, met: false, t: 0, since: 0, rate: lands ? (wind + cut) / lands : 1 });
    this.raise(2.2);
  }

  /** Hands up for so many seconds. */
  raise(seconds: number): void { this.keeps = Math.max(this.keeps, seconds); }
  /** Both arms before the face. */
  cover(seconds: number): void { this.hides = Math.max(this.hides, seconds); }
  stop(): void { this.t = null; this.at = this.done = null; this.keeps = this.hides = this.up = this.hidden = 0; }

  /** Over the clips, every frame. */
  pose(dt: number): void {
    this.keeps = Math.max(0, this.keeps - dt);
    this.hides = Math.max(0, this.hides - dt);
    this.up += ((this.keeps > 0 || this.hides > 0 ? 1 : 0) - this.up) * (1 - Math.exp(-dt * 10));
    this.hidden += ((this.hides > 0 ? 1 : 0) - this.hidden) * (1 - Math.exp(-dt * 16));
    if (this.t === null) this.since += dt;
    if (this.t === null && this.up < 0.02) return;
    const { root, bones } = this, bone = (n: string) => bones.get(n)!, f = FIST[this.punch];
    root.updateWorldMatrix(true, true);
    const size = root.scale.y || 1, tall = root.worldToLocal(bone('head').getWorldPosition(A)).y;
    let blow: Thrown | null = null, lands = false;
    if (this.t !== null) {
      this.t += dt * this.rate;
      if (!this.met) {
        // Straight at it, and no farther than the skin.
        if (this.at) { this.to.copy(this.at()); A.copy(root.position).setY(this.to.y).sub(this.to).normalize(); this.to.addScaledVector(A, this.punch === 'baton' ? LONG : SKIN); }
        else this.to.copy(root.localToWorld(A.set(0, tall - 0.06, 0.85)));
        if (this.t >= f.wind + f.cut) { this.met = lands = true; this.t = f.wind + f.cut; }
      }
      const to = root.worldToLocal(A.copy(this.to));
      blow = fistAt(this.punch, this.t, tall, [to.x, to.y, to.z]);
      if (this.t >= f.wind + f.cut + f.rest) this.t = null;
    }
    const twist = blow?.twist ?? 0, stoop = (blow?.stoop ?? 0) + this.hidden * 0.35 + this.up * 0.1;
    root.getWorldQuaternion(R);
    B.set(1, 0, 0).applyQuaternion(R);
    for (const name of ['spine_01', 'spine_02', 'spine_03']) { turnWorld(bone(name), Q.setFromAxisAngle(UP, twist / 3)); turnWorld(bone(name), Q.setFromAxisAngle(B, stoop * 0.2)); }
    // The face stays on the other, whatever the shoulders do.
    turnWorld(bone('head'), Q.setFromAxisAngle(UP, -twist * 0.85));
    for (const s of ['l', 'r'] as const) {
      const hand = bone(`hand_${s}`), now = root.worldToLocal(hand.getWorldPosition(new Vector3())), g = guardAt(s, tall);
      const rest = A.set(mix(g[0], (s === 'l' ? 1 : -1) * 0.07, this.hidden), g[1] + this.hidden * 0.12, mix(g[2], 0.19, this.hidden));
      now.lerp(rest, this.up);
      if (blow && f.hand === s) now.set(...blow.hand);
      reach(bone(`upperarm_${s}`), bone(`lowerarm_${s}`), hand, root.localToWorld(now));
    }
    const stick = blow && this.punch === 'baton' ? bone('hand_r').getObjectByName('baton') : undefined;
    if (stick) {
      // Up behind the shoulder, and then down on it.
      const t = this.t ?? f.wind + f.cut + f.rest, k = Math.max(0, Math.min(1, (t - f.wind) / f.cut)), out = Math.min(1, t / f.wind) * Math.min(1, (f.wind + f.cut + f.rest - t) / f.rest);
      const want = B.set(0.12 * k, mix(0.95, -0.05, k), mix(-0.35, 1, k)).normalize().applyQuaternion(R).clone();
      A.copy(ALONG).applyQuaternion(stick.getWorldQuaternion(Q));
      turnWorld(bone('hand_r'), new Quaternion().slerp(Q.setFromUnitVectors(A, want), Math.min(1, out * 1.6)));
    }
    if (!lands) return;
    // The knuckles are a little beyond the wrist.
    const gap = bone(`hand_${f.hand}`).getWorldPosition(A).distanceTo(this.to), done = this.done;
    this.done = null;
    done?.(this.at !== null && gap < MISS * size);
  }
}
