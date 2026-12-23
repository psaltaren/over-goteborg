// How the crowbar goes: where the hand is and which way the bar points at every moment of a blow, in the body's own
// frame (+z ahead, +x to the left, from the feet). Pure, so that what is drawn and what strikes are the same thing.

import type { V3 } from './impact';

export const BAR = 0.6;
/** Round from either side; held, from over the head; a thrust while one backs off; low round the legs with a step aside; a leap out of a run; and the end of one who lies there. */
export type Blow = 'left' | 'right' | 'over' | 'stab' | 'sweep' | 'leap' | 'finish';
/** Seconds: the arm back, the blow itself, and back to rest. */
export const TIMES: Record<Blow, { wind: number; cut: number; rest: number }> = {
  left: { wind: 0.15, cut: 0.22, rest: 0.26 }, right: { wind: 0.13, cut: 0.22, rest: 0.28 }, over: { wind: 0.36, cut: 0.17, rest: 0.46 },
  stab: { wind: 0.12, cut: 0.13, rest: 0.22 }, sweep: { wind: 0.2, cut: 0.24, rest: 0.3 }, leap: { wind: 0.3, cut: 0.17, rest: 0.4 }, finish: { wind: 0.3, cut: 0.15, rest: 0.42 },
};
/** What each is worth against the same speed in a blow from the side: the harm, the push, and the breath it costs. */
export const WORTH: Record<Blow, { harm: number; push: number; breath: number }> = {
  left: { harm: 1, push: 1, breath: 0.03 }, right: { harm: 1, push: 1, breath: 0.03 }, over: { harm: 1, push: 1, breath: 0.13 },
  stab: { harm: 1.6, push: 3.6, breath: 0.05 }, sweep: { harm: 0.45, push: 5.2, breath: 0.07 }, leap: { harm: 1.25, push: 1.5, breath: 0.14 }, finish: { harm: 3, push: 0.8, breath: 0.08 },
};
/** The third quick one in a row takes this much harder, and costs this much more. */
export const THIRD = { harm: 1.6, push: 1.5, breath: 2 } as const;
export interface Held { hand: V3; way: V3; twist: number; stoop: number }

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const soft = (k: number) => k * k * (3 - 2 * k);
const unit = ([x, y, z]: V3): V3 => { const d = Math.hypot(x, y, z) || 1; return [x / d, y / d, z / d]; };

/** Ready: the bar up before the right shoulder. */
export const READY: Held = { hand: [-0.24, 1.18, 0.34], way: unit([0.12, 0.85, 0.3]), twist: -0.12, stoop: 0 };

/** Round the body at the height it is meant for. */
function round(angle: number, height: number): Held {
  const a = angle * 0.6, low = Math.max(0, 1 - height / 1.1), y = mix(1.22 - low * 0.25, height, height > 1.2 ? 0.8 : 0.45);
  return { hand: [Math.sin(a) * 0.46 - 0.04, y, 0.06 + Math.cos(a) * 0.44], way: unit([Math.sin(angle), (height - y) / BAR, Math.cos(angle)]), twist: angle * 0.3, stoop: low * 0.7 };
}
/** Over the head and down, ending at the height it is meant for. */
function over(angle: number, height: number): Held {
  const low = Math.max(0, 1 - height / 1.2), down = Math.max(0, Math.min(1, (2.4 - angle) / 2.8));
  return { hand: [-0.1 + 0.06 * down, 1.36 + 0.5 * Math.sin(angle * 0.8) - low * 0.42 * down, 0.1 + 0.48 * Math.cos(angle * 0.75)], way: unit([0.05, Math.sin(angle), Math.cos(angle)]), twist: 0.05, stoop: low * down };
}

/** Straight ahead from the hip. */
function thrust(k: number, height: number): Held {
  const to = Math.min(1.35, Math.max(0.7, height)), y = mix(1.06, mix(1.1, to, 0.6), k);
  return { hand: [mix(-0.22, -0.05, k), y, mix(-0.04, 0.6, k)], way: unit([mix(0.12, 0.04, k), mix(0.1, (to - y) / BAR, k), 1]), twist: mix(-0.45, 0.3, k), stoop: 0.12 * k };
}
/** Both hands, the point straight down. */
function down(k: number, height: number): Held {
  return { hand: [mix(-0.06, 0, k), mix(1.62, Math.max(0.62, height + 0.5), k), mix(0.34, 0.5, k)], way: unit([0.02, -1, mix(0.32, 0.08, k)]), twist: 0, stoop: mix(0, 0.75, k) };
}

const between = (a: Held, b: Held, k: number): Held => ({
  hand: a.hand.map((v, i) => mix(v, b.hand[i], k)) as V3, way: unit(a.way.map((v, i) => mix(v, b.way[i], k)) as V3), twist: mix(a.twist, b.twist, k), stoop: mix(a.stoop, b.stoop, k),
});

/** The bar `t` seconds into a blow meant for something at `height`. */
export function swingAt(blow: Blow, t: number, height: number): Held {
  const { wind, cut, rest } = TIMES[blow];
  const way = blow === 'over' || blow === 'leap' ? over : blow === 'stab' ? thrust : blow === 'finish' ? down : round;
  const [from, to] = blow === 'stab' || blow === 'finish' ? [0, 1] : blow === 'sweep' ? [-2.2, 1.7] : blow === 'left' ? [-2.0, 1.6] : blow === 'right' ? [1.8, -1.6] : [2.4, height < 0.7 ? -1.05 : -0.45];
  if (t < wind) return between(READY, way(from, height), soft(t / wind));
  if (t < wind + cut) return way(mix(from, to, ((t - wind) / cut) ** 1.25), height);
  return between(way(to, height), READY, soft(Math.min(1, (t - wind - cut) / rest)));
}

export const lasts = (blow: Blow): number => TIMES[blow].wind + TIMES[blow].cut + TIMES[blow].rest;
