import { describe, expect, test } from 'bun:test';
import en from '../src/game/i18n/en.json';
import sv from '../src/game/i18n/sv.json';
import { Hunter, noiseOf, PACES, sightRange, type Senses } from '../src/game/city/hunt/hunter';
import { Ground, OPEN, TRACK, type WalkFile } from '../src/game/city/hunt/nav';
import { Walker } from '../src/game/city/hunt/walker';
import { PLACES, type Pt } from '../src/game/city/geo';
import walk from '../src/game/city/hunt/walk.json';

const ground = new Ground(walk as WalkFile);
/** The same chances every run. */
function chance(seed: number): () => number {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}
const DT = 1 / 30;

describe('the ground', () => {
  test('has room at every place the hunt goes to, the trams on their tracks, and one way between them all', () => {
    for (const p of [[66, -306], PLACES.Brunnsparken, PLACES.Domkyrkan, PLACES.Drottningtorget] as Pt[]) {
      expect(ground.nearest(...p, 4)).toBeGreaterThanOrEqual(0);
      expect(ground.path(66, -306, ...p)).not.toBeNull();
    }
    expect(ground.kinds.filter((k) => k === TRACK).length).toBeGreaterThan(5000);
  });

  test('never leads through a house or the water', () => {
    const way = ground.path(66, -306, ...PLACES.Domkyrkan)!;
    let [x, z] = [66, -306];
    for (const [a, b] of way) {
      for (let i = 0; i <= 50; i++) expect(ground.open(x + ((a - x) * i) / 50, z + ((b - z) * i) / 50)).toBe(true);
      [x, z] = [a, b];
    }
    expect(Math.hypot(x - PLACES.Domkyrkan[0], z - PLACES.Domkyrkan[1])).toBeLessThan(5);
  });
});

describe('the one who walks', () => {
  test('gets between fifty places drawn at random without being held fast', () => {
    const random = chance(7), w = new Walker(ground, 66, -306);
    let from: Pt = [66, -306], worst = 0;
    for (let n = 0; n < 50; n++) {
      const to = ground.somewhere(from[0], from[1], 40, 260, random)!;
      expect(to).not.toBeNull();
      const way = ground.path(w.x, w.z, ...to)!;
      let length = 0, [x, z] = [w.x, w.z];
      for (const [a, b] of way) { length += Math.hypot(a - x, b - z); [x, z] = [a, b]; }
      let t = 0;
      while (!w.go(DT, to, PACES.chase) && t < 400) t += DT;
      expect(Math.hypot(w.x - to[0], w.z - to[1])).toBeLessThan(1);
      worst = Math.max(worst, t / (length / PACES.chase + 2));
      from = to;
    }
    expect(worst).toBeLessThan(1.35);
  });
});

describe('the hunter', () => {
  const senses = (more: Partial<Senses>): Senses => ({ x: 0, z: 0, yaw: 0, player: [0, 10], sight: true, light: 1, sneaking: false, noise: 0, trail: null, ...more });

  test('sees far under a lamp and hardly at all in the dark, and not behind their back', () => {
    const h = new Hunter();
    expect(h.sees(senses({ player: [0, 40] }))).toBe(true);
    expect(h.sees(senses({ player: [0, 40], light: 0.1 }))).toBe(false);
    expect(h.sees(senses({ player: [0, -10] }))).toBe(false);
    expect(h.sees(senses({ sight: false }))).toBe(false);
    expect(sightRange(0, true)).toBeLessThan(5);
  });

  test('only follows until the story lets them chase', () => {
    const h = new Hunter();
    for (let i = 0; i < 100; i++) h.think(DT, senses({}));
    expect(h.mood).toBe('stalk');
    h.let = true;
    h.think(DT, senses({}));
    expect(h.mood).toBe('chase');
  });

  test('loses who hides in the dark, looks for a while, and goes back to following', () => {
    const h = new Hunter(chance(3), (from) => [from[0] + 6, from[1]]);
    h.chase([0, 10]);
    const hidden = senses({ sight: false, light: 0, sneaking: true, noise: 1.5, player: [0, 60] });
    for (let t = 0; t < 4; t += DT) h.think(DT, hidden);
    expect(h.mood).toBe('search');
    for (let t = 0; t < 40; t += DT) h.think(DT, hidden);
    expect(h.mood).toBe('stalk');
  });

  test('goes after blood on the ground, and finds who runs near', () => {
    const h = new Hunter(chance(3));
    h.chase([0, 0]);
    h.reel(0.1);
    h.think(1, senses({ sight: false }));
    expect(h.mood).toBe('search');
    h.last = [0, 0];
    expect(h.think(DT, senses({ sight: false, player: [50, 50], trail: [4, 3] }))?.to).toEqual([4, 3]);
    h.think(DT, senses({ sight: false, player: [12, 0], noise: noiseOf(7, false, false) }));
    expect(h.last).toEqual([12, 0]);
  });

  test('is slower than a run and faster than a walk', () => {
    expect(PACES.chase).toBeLessThan(9 * 0.78);
    expect(PACES.chase).toBeGreaterThan(4.4 * 0.78);
  });
});

describe('the words', () => {
  test('are the same in both languages, and end the story the same ways', () => {
    const keys = (o: object, at = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${at}${k}.`) : [`${at}${k}`]));
    expect(keys(en.jakt).sort()).toEqual(keys(sv.jakt).sort());
    expect(sv.jakt.ends.length).toBe(3);
    expect(JSON.stringify(sv.jakt) + JSON.stringify(en.jakt)).not.toContain('\u2014');
  });
});
void OPEN;
