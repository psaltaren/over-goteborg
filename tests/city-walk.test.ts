// Walking in the city: the player's own controller over the ground `CityWorld` lays, as the game steps it.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { Vector3 } from 'three';
import { PLACES, STREET_Y } from '../src/game/city/geo';
import { CityWorld } from '../src/game/city/world';
import { loadRapier, Physics } from '../src/game/physics';

const R = await loadRapier();
// The player listens for keys and the mouse: nothing to hear here. Taken away again, for the tests that run after.
const stage = globalThis as { window?: unknown; document?: unknown };
const before = { window: stage.window, document: stage.document };
const deaf = { addEventListener: () => {} };
beforeAll(() => { stage.window ??= deaf; stage.document ??= deaf; });
afterAll(() => {
  for (const key of ['window', 'document'] as const) if (before[key] === undefined) delete stage[key]; else stage[key] = before[key];
});
const { Player } = await import('../src/game/player');

test('someone walking across the city never stops on flat ground, whatever the frame rate', () => {
  const physics = new Physics(R);
  new CityWorld(physics, () => 0);
  physics.step(1 / 60);
  const player = new Player(physics, new Vector3(0, STREET_Y + 0.3, 0), 0);
  player.enabled = true;
  for (const [name, [x, z]] of Object.entries(PLACES)) for (const rate of [30, 60, 120]) {
    player.teleport(new Vector3(x, STREET_Y + 0.3, z), name.length);
    for (let i = 0; i < rate / 2; i++) { physics.step(1 / rate); player.update(1 / rate); }
    player.setTouchMovement(1, 0);
    const from = player.feet.clone();
    let low = 0;
    for (let i = 0; i < rate * 4; i++) { physics.step(1 / rate); player.update(1 / rate); low = Math.min(low, player.feet.y - STREET_Y); }
    player.setTouchMovement(0, 0);
    const went = Math.hypot(player.feet.x - from.x, player.feet.z - from.z);
    // 4.4 m/s for four seconds.
    expect(went, `${name} at ${rate} fps`).toBeGreaterThan(17);
    expect(low, `${name} at ${rate} fps: sunk into the ground`).toBeGreaterThan(-0.03);
  }
});

test('the ground lets go under the street, and holds again up on it', () => {
  const physics = new Physics(R);
  const world = new CityWorld(physics, () => 0);
  const [x, z] = PLACES.Brunnsparken;
  const free = () => { physics.step(1 / 60); return physics.free(x, STREET_Y - 12, z); };
  expect(free()).toBe(false);
  world.under = true;
  expect(free()).toBe(true);
  world.under = false;
  expect(free()).toBe(false);
});
