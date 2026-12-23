// The couriers are not all alike: some run, some weigh too much to push, and one calls the others. The light of the
// phone says which. Pure.

import type { Act } from './night';

export type Kind = 'plain' | 'runner' | 'heavy' | 'caller';
export interface Make {
  /** What it takes against a plain one, what it weighs, how large it is. */
  takes: number; weight: number; size: number;
  /** Its walk, m/s, if not its own; and how fast it rushes against the others. */
  pace: number | null; haste: number;
  /** The phone's light. */
  light: [number, number, number];
  /** At most so many at a time, and so many where there is only room for a few. */
  most: number; few: number;
}

export const KINDS: Record<Kind, Make> = {
  plain: { takes: 1, weight: 75, size: 1, pace: null, haste: 1, light: [0.62, 0.9, 1.05], most: 99, few: 99 },
  runner: { takes: 0.55, weight: 58, size: 0.97, pace: 2.3, haste: 1.32, light: [1.1, 0.78, 0.16], most: 2, few: 1 },
  heavy: { takes: 2.1, weight: 190, size: 1.12, pace: 0.8, haste: 0.72, light: [1.15, 0.2, 0.14], most: 2, few: 1 },
  caller: { takes: 0.8, weight: 70, size: 1, pace: 1.3, haste: 1, light: [1.25, 1.25, 1.25], most: 1, few: 1 },
};
/** One that is done with, and whose phone still works. */
export const LOOT: [number, number, number] = [0.3, 1.1, 0.42];

export type Mix = Partial<Record<Kind, number>>;
/** How often each comes, of all that come: one new kind at a time. */
export function mixOf(act: Act, wave: number): Mix {
  if (act === 'brunn') return { runner: 0.18 };
  if (act === 'station') return { runner: 0.2, heavy: 0.1, caller: 0.08 };
  if (act === 'wave') return [{ runner: 0.15 }, { runner: 0.15, heavy: 0.1 }, { runner: 0.18, heavy: 0.08, caller: 0.08 }][wave - 1] ?? {};
  if (act === 'free') return wave < 2 ? { runner: 0.2 } : { runner: 0.25, heavy: 0.15, caller: 0.12 };
  return {};
}

/** Which one comes next; `up` are those there already. */
export function pick(mix: Mix, up: Kind[], few: boolean, roll: number): Kind {
  for (const [kind, odds] of Object.entries(mix) as Array<[Kind, number]>) {
    if (roll < odds) return up.filter((k) => k === kind).length < KINDS[kind][few ? 'few' : 'most'] ? kind : 'plain';
    roll -= odds;
  }
  return 'plain';
}

/** How the caller goes about it: keeps this far off, looks up for so long, and rests so long between. */
export const CALL = { near: 7, far: 13, wind: 1.1, rest: 13, reach: 30, rush: 1.6 } as const;
