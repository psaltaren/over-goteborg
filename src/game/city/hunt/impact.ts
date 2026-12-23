// What happens when something hits a body: where it takes (each part is a capsule round its bone), how hard and from
// where, whether the one struck keeps their feet, and what gives way. The same sums for a crowbar, a bullet, a shoulder
// and a car. Pure: no three.js, so the tests can strike a thousand blows by themselves.

export type V3 = [number, number, number];

export type Part = 'head' | 'chest' | 'belly' | 'upperarm_l' | 'upperarm_r' | 'lowerarm_l' | 'lowerarm_r' | 'thigh_l' | 'thigh_r' | 'calf_l' | 'calf_r';

/** Each part, the joints it runs between, how thick it is, and how far it goes on past the last of them. */
export const PARTS: Array<{ part: Part; from: string; to: string; r: number; past: number }> = [
  { part: 'head', from: 'neck_01', to: 'head', r: 0.115, past: 0.12 },
  { part: 'chest', from: 'spine_02', to: 'neck_01', r: 0.17, past: -0.03 },
  { part: 'belly', from: 'pelvis', to: 'spine_02', r: 0.165, past: 0 },
  ...(['l', 'r'] as const).flatMap((s): Array<{ part: Part; from: string; to: string; r: number; past: number }> => [
    { part: `upperarm_${s}`, from: `upperarm_${s}`, to: `lowerarm_${s}`, r: 0.065, past: 0 },
    { part: `lowerarm_${s}`, from: `lowerarm_${s}`, to: `hand_${s}`, r: 0.05, past: 0.12 },
    { part: `thigh_${s}`, from: `thigh_${s}`, to: `calf_${s}`, r: 0.09, past: 0 },
    { part: `calf_${s}`, from: `calf_${s}`, to: `foot_${s}`, r: 0.065, past: 0.05 },
  ]),
];

export interface Capsule { part: Part; a: V3; b: V3; r: number }

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const along = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const size = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** The nearest points of two stretches: how far along each, and how far apart. */
export function nearest(p1: V3, q1: V3, p2: V3, q2: V3): { s: number; t: number; d: number } {
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  let s = 0, t = 0;
  if (a < 1e-9) t = e < 1e-9 ? 0 : clamp(f / e);
  else {
    const c = dot(d1, r);
    if (e < 1e-9) s = clamp(-c / a);
    else {
      const b = dot(d1, d2), den = a * e - b * b;
      s = den > 1e-9 ? clamp((b * f - c * e) / den) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); }
    }
  }
  return { s, t, d: size(sub(along(p1, q1, s), along(p2, q2, t))) };
}

export interface Touch {
  part: Part;
  /** Where, and how far out along the weapon (0 the hand, 1 the tip). */
  at: V3; out: number;
  /** How fast it moved there, m/s, and how squarely it took: 1 straight on, 0 along the surface. */
  v: V3; square: number;
  /** How far through this stretch of time, 0 to 1. */
  k: number;
}

/**
 * The first thing a bar meets on its way from one place to the next over `dt` seconds. The way is walked in steps
 * shorter than an arm is thick, so nothing is ever jumped over however fast it goes.
 */
export function sweep(a0: V3, b0: V3, a1: V3, b1: V3, dt: number, caps: Capsule[], thick = 0.015): Touch | null {
  const n = Math.max(1, Math.ceil(Math.max(size(sub(a1, a0)), size(sub(b1, b0))) / 0.04));
  for (let i = 1; i <= n; i++) {
    const a = along(a0, a1, i / n), b = along(b0, b1, i / n);
    let best: { cap: Capsule; s: number; t: number; d: number } | null = null, deep = 0;
    for (const cap of caps) {
      const near = nearest(a, b, cap.a, cap.b), into = cap.r + thick - near.d;
      if (into > deep) { deep = into; best = { cap, ...near }; }
    }
    if (!best) continue;
    const at = along(a, b, best.s), core = along(best.cap.a, best.cap.b, best.t);
    const was = along(a0, b0, best.s), to = along(a1, b1, best.s), v = sub(to, was).map((c) => c / dt) as V3;
    const speed = size(v), into = sub(core, at), depth = size(into);
    return { part: best.cap.part, at, out: best.s, v, square: speed < 1e-6 || depth < 1e-6 ? 1 : clamp(dot(v, into) / (speed * depth)), k: i / n };
  }
  return null;
}

/** The first body a straight shot meets, and how far off; `at` is where it goes in. */
export function shot(from: V3, way: V3, far: number, caps: Capsule[]): { part: Part; at: V3; d: number } | null {
  let best: { part: Part; at: V3; d: number } | null = null;
  for (const cap of caps) {
    const to: V3 = [from[0] + way[0] * far, from[1] + way[1] * far, from[2] + way[2] * far];
    const near = nearest(from, to, cap.a, cap.b);
    if (near.d >= cap.r) continue;
    const d = Math.max(0, near.s * far - Math.sqrt(cap.r ** 2 - near.d ** 2));
    if (!best || d < best.d) best = { part: cap.part, at: [from[0] + way[0] * d, from[1] + way[1] * d, from[2] + way[2] * d], d };
  }
  return best;
}

export type Tool = 'light' | 'heavy' | 'shot' | 'wheels';
/** What each part takes before it gives way. The head decides; a limb is lost; the trunk only sways. */
const TAKES: Partial<Record<Part, number>> = { head: 100, upperarm_l: 70, upperarm_r: 70, lowerarm_l: 50, lowerarm_r: 50, thigh_l: 110, thigh_r: 110, calf_l: 65, calf_r: 65 };
/** Below this much in one blow nothing is ever torn off, however hurt it is. */
export const TEARS = 34;

export interface Hurt {
  dead: boolean;
  /** Torn off here. */
  off: Part | null;
  /** The leg no longer carries. */
  lame: boolean;
}

/** How badly hurt each part is, and what the next blow does. */
export class Wounds {
  readonly left = new Map<Part, number>(Object.entries(TAKES) as Array<[Part, number]>);
  readonly gone = new Set<Part>();
  readonly lame = new Set<Part>();
  dead = false;

  /** `tough` takes so much more, or less, everywhere. */
  constructor(tough = 1) { if (tough !== 1) for (const [part, much] of this.left) this.left.set(part, much * tough); }

  /** Whether the part is still there: a forearm goes with its arm. */
  has(part: Part): boolean { return !this.gone.has(part) && !(part.startsWith('lowerarm') && this.gone.has(part.replace('lower', 'upper') as Part)); }

  /** `force` as `forceOf` gives it; `phone` when it took the phone on the chest. */
  take(part: Part, force: number, tool: Tool, phone = false): Hurt {
    const out: Hurt = { dead: false, off: null, lame: false };
    if (!this.has(part)) return out;
    const was = this.left.get(part);
    if (phone) out.dead = true;
    if (was !== undefined) {
      const now = was - force;
      this.left.set(part, now);
      if (part === 'head') {
        out.dead ||= now <= 0;
        // Only a full blow takes it clean off, or a car.
        if (now <= -20 && tool !== 'light') out.off = 'head';
      } else if (part.startsWith('thigh')) {
        if (now <= 0 && !this.lame.has(part)) { this.lame.add(part); out.lame = true; }
      } else if (now <= 0 && force >= TEARS) {
        out.off = part;
        if (part.startsWith('calf')) out.lame = true;
      }
    }
    if (out.off) this.gone.add(out.off);
    if (out.dead) this.dead = true;
    return out;
  }

  /** Neither leg to stand on is needed: one gone is enough to go on the arms. */
  get crawls(): boolean { return this.lame.size > 0 || this.gone.has('calf_l') || this.gone.has('calf_r'); }
  get arms(): number { return (['lowerarm_l', 'lowerarm_r'] as const).filter((p) => this.has(p)).length; }
}

/** What a blow with the bar is worth: half the weight that is in it times the speed squared, less the more it glances. */
export function forceOf(tool: 'light' | 'heavy', touch: Pick<Touch, 'v' | 'square'>): number {
  const mass = tool === 'heavy' ? 2.1 : 0.62, v = Math.min(18, size(touch.v));
  return 0.5 * mass * v * v * (0.25 + 0.75 * touch.square);
}

/** The push in it, in newton seconds: what the balance has to answer. */
export const pushOf = (tool: 'light' | 'heavy', touch: Pick<Touch, 'v' | 'square'>): number => (tool === 'heavy' ? 3.4 : 1.9) * Math.min(18, size(touch.v)) * (0.3 + 0.7 * touch.square);

/**
 * How well someone stands against a push along (`dx`, `dz`): feet that reach out that way hold (0.7), feet together or
 * one in the air do not (1.35). `feet` relative to the body's middle, only those on the ground.
 */
export function footing(dx: number, dz: number, feet: Array<[number, number]>): number {
  const most = feet.length ? Math.max(...feet.map(([x, z]) => x * dx + z * dz)) : -0.2;
  return Math.max(0.7, Math.min(1.35, 1.2 - most * 1.6));
}

export type Sway = 'stands' | 'sways' | 'staggers' | 'falls';

/** On one's feet: every push takes some of it, high ones more than low ones, and it comes back by itself. */
export class Balance {
  left = 1;
  constructor(readonly weight = 75) {}

  push(newtonSeconds: number, height: number, feet = 1): Sway {
    const lever = 0.55 + 0.6 * clamp(height / 1.7);
    this.left -= (newtonSeconds / this.weight) * 1.5 * lever * feet;
    return this.left <= 0 ? 'falls' : this.left < 0.45 ? 'staggers' : this.left < 0.9 ? 'sways' : 'stands';
  }

  update(dt: number): void { this.left = Math.min(1, Math.max(0, this.left) + dt * 0.4); }
}

/** One joint knocked out of its pose and pulled back by its muscles: a turn about each axis, in radians, as a damped spring. */
export class Joint {
  readonly at: V3 = [0, 0, 0];
  readonly v: V3 = [0, 0, 0];
  constructor(private readonly stiff = 90, private readonly damp = 9, private readonly most = 1.1) {}

  knock(x: number, y: number, z: number): void { this.v[0] += x; this.v[1] += y; this.v[2] += z; }

  update(dt: number): boolean {
    // Steps short enough that the spring never blows up, whatever the frame rate.
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      this.v[k] += (-this.stiff * this.at[k] - this.damp * this.v[k]) * h;
      this.at[k] += this.v[k] * h;
    }
    const far = size(this.at);
    if (far > this.most) for (let k = 0; k < 3; k++) { this.at[k] *= this.most / far; this.v[k] *= 0.4; }
    return far > 0.002 || size(this.v) > 0.02;
  }
}
