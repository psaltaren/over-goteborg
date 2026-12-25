// The canals as the hunt has them (`src/game/city/canal.ts`): where there is water, what goes over it, and the hole in
// the ground it lies in.

import { describe, expect, test } from 'bun:test';
import { ShapeUtils, Vector2, Vector3 } from 'three';
import { decks, wetIn } from '../src/game/city/canal';
import type { Pt } from '../src/game/city/geo';
import { less } from '../src/game/world/streetOsm';

const canal: Pt[][] = [[[-50, -6], [50, -6], [50, 6], [-50, 6]], [[10, -2], [14, -2], [14, 2], [10, 2]]];

describe('the canal', () => {
  test('is wet but for its islands', () => {
    expect(wetIn([canal], 0, 0)).toBe(true);
    expect(wetIn([canal], 12, 0)).toBe(false);
    expect(wetIn([canal], 0, 8)).toBe(false);
  });

  test('a street over it gets a deck from quay to quay, and one along it none', () => {
    const across = decks([canal], [{ line: [[-20, -40], [-20, 40]], half: 4 }]);
    expect(across.length).toBe(1);
    expect(across[0].a[1]).toBeLessThanOrEqual(-6);
    expect(across[0].b[1]).toBeGreaterThanOrEqual(6);
    expect(across[0].b[1] - across[0].a[1]).toBeLessThan(14);
    expect(decks([canal], [{ line: [[-40, 10], [40, 10]], half: 3.5 }])).toEqual([]);
  });
});

describe('the hole it lies in', () => {
  const area = (p: Vector3[]) => Math.abs(ShapeUtils.area(p.map((v) => new Vector2(v.x, v.z)))), v = (x: number, z: number) => new Vector3(x, 0, z);
  const tri = (...p: Array<[number, number]>) => p.map(([x, z]) => new Vector2(x, z));

  test('what is left is what was there less the triangle, whichever way it is wound', () => {
    const square = [v(0, 0), v(10, 0), v(10, 10), v(0, 10)];
    for (const t of [tri([2, 2], [6, 2], [2, 6]), tri([2, 6], [6, 2], [2, 2])]) expect(less(square, t).reduce((n, p) => n + area(p), 0)).toBeCloseTo(92, 6);
  });

  test('covered, nothing is left; apart, all of it', () => {
    const small = [v(1, 1), v(2, 1), v(1, 2)];
    expect(less(small, tri([-10, -10], [30, -10], [-10, 30])).length).toBe(0);
    expect(less(small, tri([20, 20], [30, 20], [20, 30])).reduce((n, p) => n + area(p), 0)).toBeCloseTo(0.5, 6);
  });
});
