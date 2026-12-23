import { describe, expect, test } from 'bun:test';
import { apart, BLOW, Fighter, GIRTH, Grip, type Bodied } from '../src/game/city/hunt/fight';

const anywhere = () => true;
const gap = (a: Bodied, b: Bodied) => Math.hypot(a.x - b.x, a.z - b.z);
function chance(seed: number): () => number {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

describe('bodies', () => {
  test('nobody stands in anybody else, not even exactly', () => {
    for (const d of [0, 0.05, 0.3, 0.6]) {
      const a = { x: 3, z: 4, firm: 0.5 }, b = { x: 3 + d, z: 4, firm: 0 };
      expect(apart([a, b], anywhere).length).toBe(1);
      expect(gap(a, b)).toBeGreaterThan(GIRTH * 2 - 1e-6);
    }
  });

  test('those who do not touch are left alone', () => {
    const a = { x: 0, z: 0, firm: 0 }, b = { x: 0.7, z: 0, firm: 0 };
    expect(apart([a, b], anywhere)).toEqual([]);
    expect([a.x, b.x]).toEqual([0, 0.7]);
  });

  test('someone against a wall gives no way: the other does', () => {
    const wall = (x: number) => x < 1;
    const a = { x: 0.7, z: 0, firm: 0.5 }, b = { x: 0.95, z: 0, firm: 0 };
    apart([a, b], wall);
    expect(b.x).toBeLessThan(1);
    expect(gap(a, b)).toBeGreaterThan(GIRTH * 2 - 1e-6);
  });

  test('a hundred crowds of five, dropped in a heap, all come apart', () => {
    const random = chance(11);
    let least = Infinity;
    for (let n = 0; n < 100; n++) {
      const all = Array.from({ length: 5 }, (_, i) => ({ x: random() * 0.9, z: random() * 0.9, firm: [0.5, 0.3, 0, 0, 0][i] }));
      apart(all, anywhere);
      all.forEach((a, i) => all.slice(i + 1).forEach((b) => { least = Math.min(least, gap(a, b)); }));
    }
    expect(least).toBeGreaterThan(GIRTH * 2 - 0.02);
  });

  test('walking into someone for ten seconds never ends inside them', () => {
    const me = { x: 0, z: 0, firm: 0.5 }, other = { x: 2, z: 0.02, firm: 0 };
    let least = Infinity;
    for (let t = 0; t < 10; t += 1 / 60) { me.x += (other.x > me.x ? 1 : -1) * 3 / 60; apart([me, other], anywhere); least = Math.min(least, gap(me, other)); }
    expect(least).toBeGreaterThan(GIRTH * 2 - 1e-6);
  });
});

describe('a fight', () => {
  test('three blows and a passer-by is down', () => {
    const f = new Fighter(3);
    expect([f.struck(1), f.struck(1), f.struck(1)]).toEqual([false, false, true]);
  });

  test('the brave hit back, with the arm back first so that it can be seen coming', () => {
    const f = new Fighter(3, chance(5));
    f.struck(1);
    let t = 0, wound: number | null = null, landed: number | null = null;
    while (t < 5 && landed === null) { t += 1 / 60; const e = f.update(1 / 60, 1, true); if (e === 'wind') wound = t; if (e === 'land') landed = t; }
    expect(wound).not.toBeNull();
    expect(landed! - wound!).toBeGreaterThan(BLOW.wind - 0.03);
  });

  test('stepping back makes it miss, and the timid never strike', () => {
    const f = new Fighter(3, chance(5)), g = new Fighter(3, chance(5));
    f.struck(1);
    g.struck(0);
    let hits = 0;
    for (let t = 0, away = false; t < 12; t += 1 / 60) {
      const e = f.update(1 / 60, away ? 2.5 : 1, true);
      if (e === 'wind') away = true; else if (t % 2 < 0.02) away = false;
      if (e === 'land') hits++;
      expect(g.update(1 / 60, 1, true)).toBeNull();
    }
    expect(hits).toBe(0);
  });

  test('a grip is torn loose by jerking, and lost by standing still', () => {
    const still = new Grip(), quick = new Grip();
    let t = 0, end: string | null = null;
    while (!end) { t += 1 / 60; end = still.update(1 / 60); }
    expect(end).toBe('lost');
    for (t = 0, end = null; !end; t += 1 / 60) { if (Math.round(t * 60) % 12 === 0) quick.jerk(); end = quick.update(1 / 60); }
    expect(end).toBe('loose');
    expect(t).toBeLessThan(1.6);
  });
});
