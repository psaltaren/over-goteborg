import { describe, expect, test } from 'bun:test';
import { inFootprint, type Footprint } from '../src/game/city/aside';
import { Ground, SHUT, type WalkFile } from '../src/game/city/hunt/nav';
import { Driving, Streets, Traffic, type World } from '../src/game/city/hunt/traffic';
import { COOL, Wanted } from '../src/game/city/hunt/wanted';
import walk from '../src/game/city/hunt/walk.json';

const streets = new Streets(new Ground(walk as WalkFile));
function chance(seed: number): () => number {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}
const DT = 1 / 30;
const world = (x: number, z: number, more: Partial<World> = {}): World => ({ x, z, souls: [], trams: [], visible: () => false, ...more });
const corners = (f: Footprint, k = 0.85): Array<[number, number]> => [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0]].map(([a, b]) => [f.x + f.dx * f.hl * a * k - f.dz * f.hw * b * k, f.z + f.dz * f.hl * a * k + f.dx * f.hw * b * k]);

describe('the streets', () => {
  test('lead on for ever, and are many enough', () => {
    expect(streets.lanes.every((l) => l.next.length > 0)).toBe(true);
    expect(streets.lanes.reduce((s, l) => s + l.length, 0)).toBeGreaterThan(4000);
  });
});

describe('the cars', () => {
  for (const [name, x, z] of [['Centralen', 100, -330], ['Brunnsparken', 322, -388], ['Domkyrkan', 716, -566]] as const) {
    test(`drive five minutes round ${name} without standing fast or running into each other`, () => {
      const t = new Traffic(streets, 10, chance(11)), w = world(x, z);
      let longest = 0, overlaps = 0, inside = 0, steps = 0, moving = 0, seen = 0;
      for (let s = 0; s < 300; s += DT) {
        t.update(DT, w);
        steps++;
        for (const c of t.cars) {
          longest = Math.max(longest, c.still);
          seen++;
          if (c.speed > 1) moving++;
          if (streets.ground.kind(c.x, c.z) === SHUT) inside++;
          for (const o of t.cars) if (o.id > c.id && Math.hypot(o.x - c.x, o.z - c.z) < 5 && corners(o.foot).some(([a, b]) => inFootprint(c.foot, a, b, -0.1))) overlaps++;
        }
      }
      expect(seen / steps).toBeGreaterThan(6);
      expect(moving / seen).toBeGreaterThan(0.6);
      expect(longest).toBeLessThan(25);
      expect(overlaps / steps).toBeLessThan(0.01);
      expect(inside / seen).toBeLessThan(0.02);
    });
  }

  test('stop for someone who stands there, and hit someone who runs out', () => {
    const t = new Traffic(streets, 1, chance(5)), w = world(322, -388);
    while (!t.cars.length) t.update(DT, w);
    t.most = 0;
    for (let s = 0; s < 3; s += DT) t.update(DT, w);
    const car = t.cars[0], far = car.point(car.s + 24);
    w.souls = [{ x: far[0], z: far[1], seen: 1 }];
    for (let s = 0; s < 8; s += DT) { t.update(DT, w); expect(inFootprint(car.foot, far[0], far[1])).toBe(false); }
    expect(car.speed).toBeLessThan(0.3);
    w.souls = [];
    for (let s = 0; s < 6; s += DT) t.update(DT, w);
    while (car.speed < 5) t.update(DT, w);
    const near = car.point(car.s + 4.4);
    w.souls = [{ x: near[0], z: near[1], seen: 0 }];
    let hit = false;
    for (let s = 0; s < 1.5; s += DT) { t.update(DT, w); hit ||= inFootprint(car.foot, near[0], near[1], 0.3); }
    expect(hit).toBe(true);
  });
});

describe('the car one drives', () => {
  test('gets up speed, turns only as it rolls, and stops at a wall', () => {
    const d = new Driving(0);
    d.drive(DT, 0, 1, 0);
    expect(d.heading).toBeCloseTo(0);
    for (let s = 0; s < 6; s += DT) d.drive(DT, 1, 0, d.heading);
    expect(d.speed).toBeGreaterThan(12);
    d.drive(DT, 1, 1, 0);
    expect(d.heading).toBeLessThan(0);
    d.met(0);
    expect(d.speed).toBeLessThan(2);
    expect(d.crash).toBeGreaterThan(10);
  });
});

describe('the police', () => {
  test('want one more for each thing done, three at most, and tire', () => {
    const w = new Wanted();
    expect(w.crime('hit')).toBe(true);
    expect(w.crime('ran over')).toBe(false);
    w.update(2, true);
    w.crime('police');
    expect(w.stars).toBe(3);
    w.update(2, true);
    expect(w.crime('theft')).toBe(false);
    expect(w.update(COOL - 1, false)).toBe(false);
    w.update(0.1, true);
    expect(w.update(COOL - 1, false)).toBe(false);
    expect(w.update(2, false)).toBe(true);
    expect(w.stars).toBe(0);
  });
});
