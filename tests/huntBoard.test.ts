import { expect, test } from 'bun:test';
import { BufferGeometry, Group, type Material, type Mesh } from 'three';
import { Board } from '../src/game/city/hunt/board';
import type { Physics } from '../src/game/physics';

test('the board takes all of itself along when the evening begins again', () => {
  const parent = new Group(), left = new Set<unknown>(), physics = { box: () => 'body', remove: (b: unknown) => left.delete(b) } as unknown as Physics;
  left.add('body');
  const board = new Board(parent, physics);
  parent.traverse((o) => {
    const { geometry, material } = o as Mesh;
    if (!(geometry instanceof BufferGeometry)) return;
    for (const thing of [geometry, material as Material]) { left.add(thing); thing.addEventListener('dispose', () => left.delete(thing)); }
  });
  expect(left.size).toBeGreaterThan(9);
  board.remove();
  expect(left.size).toBe(0);
  expect(parent.children.length).toBe(0);
});
