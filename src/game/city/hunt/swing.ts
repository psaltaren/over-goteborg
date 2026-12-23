// How the crowbar goes: where the hand is and which way the bar points at every moment of a blow, in the body's own
// frame (+z ahead, +x to the left, from the feet). Pure, so that what is drawn and what strikes are the same thing.

import type { V3 } from './impact';

export const BAR = 0.6;
export type Blow = 'left' | 'right' | 'over';
/** Seconds: the arm back, the blow itself, and back to rest. */
export const TIMES: Record<Blow, { wind: number; cut: number; rest: number }> = {
  left: { wind: 0.15, cut: 0.22, rest: 0.26 }, right: { wind: 0.13, cut: 0.22, rest: 0.28 }, over: { wind: 0.36, cut: 0.17, rest: 0.46 },
};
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

const between = (a: Held, b: Held, k: number): Held => ({
  hand: a.hand.map((v, i) => mix(v, b.hand[i], k)) as V3, way: unit(a.way.map((v, i) => mix(v, b.way[i], k)) as V3), twist: mix(a.twist, b.twist, k), stoop: mix(a.stoop, b.stoop, k),
});

/** The bar `t` seconds into a blow meant for something at `height`. */
export function swingAt(blow: Blow, t: number, height: number): Held {
  const { wind, cut, rest } = TIMES[blow];
  const way = blow === 'over' ? over : round;
  const [from, to] = blow === 'left' ? [-2.0, 1.6] : blow === 'right' ? [1.8, -1.6] : [2.4, height < 0.7 ? -1.05 : -0.45];
  if (t < wind) return between(READY, way(from, height), soft(t / wind));
  if (t < wind + cut) return way(mix(from, to, ((t - wind) / cut) ** 1.25), height);
  return between(way(to, height), READY, soft(Math.min(1, (t - wind - cut) / rest)));
}

export const lasts = (blow: Blow): number => TIMES[blow].wind + TIMES[blow].cut + TIMES[blow].rest;
