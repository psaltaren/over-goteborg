import { describe, expect, test } from 'bun:test';
import { Balance, footing, forceOf, Joint, nearest, pushOf, shot, size, sweep, Wounds, type Capsule, type V3 } from '../src/game/city/hunt/impact';

const arm: Capsule = { part: 'lowerarm_l', a: [0, 1, 1], b: [0, 1.3, 1], r: 0.05 };
const head: Capsule = { part: 'head', a: [0, 1.5, 1], b: [0, 1.75, 1], r: 0.115 };

describe('what is hit', () => {
  test('the nearest points of two stretches', () => {
    expect(nearest([0, 0, 0], [2, 0, 0], [1, 1, -1], [1, 1, 1])).toEqual({ s: 0.5, t: 0.5, d: 1 });
    expect(nearest([0, 0, 0], [1, 0, 0], [3, 0, 0], [4, 0, 0]).d).toBeCloseTo(2);
    expect(nearest([0, 0, 0], [0, 0, 0], [0, 3, 0], [0, 3, 0]).d).toBeCloseTo(3);
  });

  test('nothing is jumped over, however fast the bar goes', () => {
    for (const speed of [2, 8, 20, 60, 200]) for (const dt of [1 / 120, 1 / 60, 1 / 20]) {
      const far = speed * dt, hit = sweep([-far / 2, 1.15, 0.6], [-far / 2, 1.15, 1.2], [far / 2 + 0.01, 1.15, 0.6], [far / 2 + 0.01, 1.15, 1.2], dt, [arm]);
      if (far / 2 > 0.07) { expect(hit?.part).toBe('lowerarm_l'); expect(size(hit!.v)).toBeCloseTo(speed, -1); }
    }
  });

  test('it takes the part that is there, and misses where nothing is', () => {
    const swing = (y: number) => sweep([-0.4, y, 0.6], [-0.4, y, 1.2], [0.4, y, 0.6], [0.4, y, 1.2], 0.05, [arm, head]);
    expect(swing(1.6)?.part).toBe('head');
    expect(swing(1.1)?.part).toBe('lowerarm_l');
    expect(swing(0.4)).toBeNull();
    expect(swing(2.2)).toBeNull();
  });

  test('straight on counts for more than along the side', () => {
    const at = (z: number) => sweep([-0.4, 1.6, z - 0.7], [-0.4, 1.6, z], [0.4, 1.6, z - 0.7], [0.4, 1.6, z], 0.05, [head])!;
    expect(at(1.05).square).toBeGreaterThan(at(0.885).square + 0.2);
    expect(forceOf('light', at(1.05))).toBeGreaterThan(forceOf('light', at(0.885)));
  });

  test('a shot takes the first body on its way', () => {
    const behind: Capsule = { part: 'chest', a: [0, 1, 3], b: [0, 1.8, 3], r: 0.2 };
    expect(shot([0, 1.6, 0], [0, 0, 1], 50, [behind, head])).toMatchObject({ part: 'head' });
    expect(shot([0, 1.6, 0], [0, 0, 1], 50, [behind, head])!.d).toBeCloseTo(0.885, 2);
    expect(shot([0.3, 1.6, 0], [0, 0, 1], 50, [behind, head])).toBeNull();
    expect(shot([0, 1.6, 0], [0, 0, -1], 50, [behind, head])).toBeNull();
  });
});

const square = (speed: number) => ({ v: [speed, 0, 0] as V3, square: 1 });

describe('what it does', () => {
  test('the head: two or three light blows, or a heavy one', () => {
    let n = 0;
    for (const w = new Wounds(); !w.dead && n < 9; n++) w.take('head', forceOf('light', square(12)), 'light');
    expect(n).toBeGreaterThanOrEqual(2);
    expect(n).toBeLessThanOrEqual(3);
    const heavy = new Wounds().take('head', forceOf('heavy', square(15)), 'heavy');
    expect(heavy).toEqual({ dead: true, off: 'head', lame: false });
  });

  test('a light blow never takes a head off, and a tap takes nothing off', () => {
    const w = new Wounds();
    for (let i = 0; i < 12; i++) expect(w.take('head', 44, 'light').off).toBeNull();
    const v = new Wounds();
    for (let i = 0; i < 40; i++) expect(v.take('lowerarm_l', 6, 'light').off).toBeNull();
  });

  test('the trunk alone never kills, the phone on it does at once', () => {
    const w = new Wounds();
    for (let i = 0; i < 30; i++) expect(w.take('chest', 120, 'heavy').dead).toBe(false);
    expect(w.take('chest', 20, 'light', true).dead).toBe(true);
  });

  test('without a shin one crawls, without an arm there is one less to hold with', () => {
    const w = new Wounds();
    expect(w.take('calf_l', 90, 'shot')).toEqual({ dead: false, off: 'calf_l', lame: true });
    expect(w.crawls).toBe(true);
    expect(w.arms).toBe(2);
    w.take('upperarm_r', 90, 'shot');
    expect(w.has('lowerarm_r')).toBe(false);
    expect(w.arms).toBe(1);
    // What is gone is not hit again.
    expect(w.take('lowerarm_r', 500, 'heavy')).toEqual({ dead: false, off: null, lame: false });
  });
});

describe('keeping one\'s feet', () => {
  test('a light blow sways, two in a row stagger, a heavy one fells', () => {
    const light = pushOf('light', square(12)), heavy = pushOf('heavy', square(15));
    const b = new Balance();
    expect(b.push(light, 1.6)).toBe('sways');
    expect(['staggers', 'falls']).toContain(b.push(light, 1.6));
    expect(new Balance().push(heavy, 1.6)).toBe('falls');
  });

  test('the same push does the same each time, and a rest gives it back', () => {
    const run = () => { const b = new Balance(); b.push(20, 1.4); b.update(0.5); return b.push(15, 0.9), b.left; };
    expect(run()).toBe(run());
    const b = new Balance();
    b.push(20, 1.4);
    for (let i = 0; i < 300; i++) b.update(1 / 60);
    expect(b.left).toBe(1);
  });

  test('a foot out the way one is pushed holds; feet together do not', () => {
    expect(footing(0, 1, [[0.1, 0.3], [-0.1, -0.3]])).toBeLessThan(footing(0, 1, [[0.1, 0], [-0.1, 0]]));
    expect(footing(0, 1, [])).toBe(1.35);
  });

  test('a joint knocked aside comes back, at any frame rate', () => {
    for (const dt of [1 / 144, 1 / 60, 1 / 20]) {
      const j = new Joint();
      j.knock(9, 0, 0);
      let most = 0;
      for (let t = 0; t < 1.6; t += dt) { j.update(dt); most = Math.max(most, size(j.at)); }
      expect(most).toBeGreaterThan(0.25);
      expect(most).toBeLessThan(1.11);
      expect(size(j.at)).toBeLessThan(0.02);
    }
  });
});
