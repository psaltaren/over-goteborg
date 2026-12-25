import { describe, expect, test } from 'bun:test';
import { clear, doppler, late, through } from '../src/game/city/hunt/ears';
import { landed, limped, soaked } from '../src/game/city/hunt/scars';

describe('what a blow leaves', () => {
  test('is on the side it came from, whichever way they face', () => {
    for (let yaw = -3; yaw < 3; yaw += 0.4) {
      // Driven back along the way they face, and to their left or their right.
      const back = [-Math.sin(yaw), -Math.cos(yaw)], left = [Math.cos(yaw), -Math.sin(yaw)];
      const push = (l: number, b: number) => landed(left[0] * l + back[0] * b, left[1] * l + back[1] * b, yaw);
      expect(push(0, 1)).toBe('nose');
      expect(push(0.8, 0.6)).toBe('right');
      expect(push(-0.8, 0.6)).toBe('left');
      expect(push(0, -1)).toBeNull();
    }
  });
});

describe('one who limps', () => {
  test('is as long on both legs together as before, shorter on the bad one, and never goes back', () => {
    for (const leg of ['l', 'r'] as const) {
      let was = limped(0, 1, leg), turned = 0;
      const rates: number[] = [];
      for (let i = 1; i <= 200; i++) {
        const now = limped((i / 200) % 1, 1, leg), step = (now.cycle - was.cycle + 1) % 1;
        rates.push(step * 200);
        turned += step;
        was = now;
      }
      expect(turned).toBeCloseTo(1, 5);
      expect(Math.min(...rates)).toBeGreaterThan(0.5);
      // Quickest while the bad leg bears.
      const quick = rates.indexOf(Math.max(...rates)) / 200;
      expect(Math.min(Math.abs(quick - (leg === 'l' ? 0 : 0.5)), Math.abs(quick - (leg === 'l' ? 1 : 0.5)))).toBeLessThan(0.03);
    }
  });
  test('and not at all without the hurt', () => { for (const c of [0, 0.3, 0.8]) expect(limped(c, 0, 'l').cycle).toBeCloseTo(c, 9); });
});

test('clothes get wet in a minute or so of rain, and dry slowly', () => {
  let w = 0;
  for (let i = 0; i < 90; i++) w = soaked(w, 0.9, 1);
  expect(w).toBeCloseTo(0.9, 1);
  for (let i = 0; i < 60; i++) w = soaked(w, 0, 1);
  expect(w).toBeGreaterThan(0.6);
  expect(soaked(0, 0, 1)).toBe(0);
});

describe('a sound', () => {
  test('is duller far off, behind one, and most of all behind a wall', () => {
    expect(clear(5, false, 0)).toBeGreaterThan(clear(60, false, 0));
    expect(clear(5, false, 0)).toBeGreaterThan(clear(5, false, 1));
    expect(clear(5, true, 0)).toBeLessThan(clear(5, false, 1) * 0.2);
    expect(through(true)).toBeLessThan(1);
  });
  test('comes late from afar, and an engine that nears sounds higher', () => {
    expect(late(3)).toBe(0);
    expect(late(100)).toBeCloseTo(0.29, 2);
    expect(doppler(14)).toBeGreaterThan(1.03);
    expect(doppler(-14)).toBeLessThan(0.97);
  });
});
