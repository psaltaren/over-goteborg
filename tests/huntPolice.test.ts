import { describe, expect, test } from 'bun:test';
import { Grip } from '../src/game/city/hunt/fight';
import { Night } from '../src/game/city/hunt/night';
import { answers, Cuffs } from '../src/game/city/hunt/police';
import { Score } from '../src/game/city/hunt/score';

/** Seconds to get loose with so many jerks a second; null if it is too late. */
function out(g: { jerk(): void; update(dt: number): 'loose' | 'lost' | null }, rate: number): number | null {
  for (let t = 0, next = 0; t < 10; t += 1 / 60) {
    if (t >= next) { g.jerk(); next += 1 / rate; }
    const end = g.update(1 / 60);
    if (end) return end === 'loose' ? t : null;
  }
  return null;
}
const police = (two: boolean, spent = false) => { const c = new Cuffs(); return { jerk: () => c.jerk(two, spent), update: (dt: number) => c.update(dt, two) }; };

describe('held by the police', () => {
  test('one of them can be got away from, at about twice the time it takes from anyone else', () => {
    const other = out(new Grip(), 6)!, one = out(police(false), 6)!;
    expect(one / other).toBeGreaterThan(1.6);
    expect(one / other).toBeLessThan(3.2);
    expect(one).toBeLessThan(3);
  });
  test('two are all but too many, and nobody gets away by waiting', () => {
    expect(out(police(true), 6)).toBe(null);
    expect(out(police(true), 11)).not.toBe(null);
    expect(out(police(false), 0.001)).toBe(null);
    expect(out(police(false, true), 5)).toBe(null);
  });
});

describe('an officer', () => {
  const share = (blow: Parameters<typeof answers>[0], open = false, behind = false) => { let n = 0; for (let i = 0; i < 1000; i++) if (answers(blow, { open, behind }, () => i / 1000)) n++; return n / 1000; };
  test('turns about every other plain blow, steps out of most low ones, and none when thrown off guard or from behind', () => {
    expect(share('punch')).toBeCloseTo(0.5, 1);
    expect(share('sweep')).toBeGreaterThan(share('left'));
    expect(share('over')).toBeLessThan(share('left'));
    expect(answers('sweep', { open: false, behind: false }, () => 0)).toBe('stepped');
    for (const b of ['punch', 'left', 'sweep', 'over'] as const) expect([share(b, true), share(b, false, true)]).toEqual([0, 0]);
  });
});

describe('taken', () => {
  test('the pistol has to be fetched again, once it is the station one was on the way to', () => {
    const n = new Night(false, 'station');
    expect(n.taken()).toBe(true);
    expect(n.act).toBe('brunn');
    expect(n.armedWith().some((b) => b.do === 'gun')).toBe(true);
    expect(n.act).toBe('station');
    expect(new Night(false, 'call').taken()).toBe(false);
  });
  test('what was begun is not graded, and the next is a C at best, once', () => {
    const s = new Score();
    s.to('brunn');
    expect(s.to('station')!.grade).toBe('A');
    s.arrest();
    expect(s.to('brunn')).toBe(null);
    expect(s.to('station')!.grade).toBe('C');
    expect(s.to('wave1')!.grade).toBe('A');
    expect(s.results.map((r) => r.leg)).toEqual(['brunn', 'station']);
  });
});
