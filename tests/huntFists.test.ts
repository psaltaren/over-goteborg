import { describe, expect, test } from 'bun:test';
import { BLOW, Fighter, LANDS } from '../src/game/city/hunt/fight';
import { FIST, fistAt, guardAt, type Punch } from '../src/game/city/hunt/fists';
import type { V3 } from '../src/game/city/hunt/impact';

const ALL = Object.keys(FIST) as Punch[], TO: V3 = [0.03, 1.52, 0.68];
const off = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('a fist', () => {
  test('is where it was meant for when the blow is done, and back at the guard after', () => {
    for (const p of ALL) {
      const { wind, cut, rest, hand } = FIST[p];
      expect(off(fistAt(p, wind + cut, 1.56, TO).hand, TO)).toBeLessThan(1e-6);
      expect(off(fistAt(p, wind + cut + rest, 1.56, TO).hand, guardAt(hand, 1.56))).toBeLessThan(1e-6);
    }
  });

  test('never jumps, and no hand goes faster than a hand can', () => {
    for (const p of ALL) {
      const { wind, cut, rest } = FIST[p], dt = 1 / 240;
      for (let t = 0; t < wind + cut + rest; t += dt) expect(off(fistAt(p, t, 1.56, TO).hand, fistAt(p, t + dt, 1.56, TO).hand) / dt).toBeLessThan(19);
    }
  });

  test('has the shoulder that strikes behind it', () => {
    for (const p of ALL) { const { wind, cut, hand } = FIST[p], s = hand === 'r' ? 1 : -1; expect(fistAt(p, wind, 1.56, TO).twist * s).toBeLessThan(0); expect(fistAt(p, wind + cut, 1.56, TO).twist * s).toBeGreaterThan(0.3); }
  });
});

test('a step back once the arm goes back is enough for a fist, and not for a baton', () => {
  const meet = (lands: number) => {
    const f = new Fighter(3, () => 0.5);
    f.rouse();
    let far = 1;
    for (let t = 0; t < 3; t += 1 / 60) { const e = f.update(1 / 60, far, true, lands); if (e === 'wind') far = 1.3; if (e === 'land') return true; }
    return false;
  };
  expect(1.3).toBeLessThan(BLOW.reach);
  expect(meet(LANDS.fist)).toBe(false);
  expect(meet(LANDS.baton)).toBe(true);
});
