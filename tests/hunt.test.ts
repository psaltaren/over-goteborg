import { LAMP_H, Lamps, thrown } from '../src/game/city/hunt/cast';
import { describe, expect, test } from 'bun:test';
import { ENDS } from '../src/game/city/hunt/deeds';
import en from '../src/game/i18n/en.json';
import sv from '../src/game/i18n/sv.json';
import { PICKUP } from '../src/game/city/evening/delivery';
import { Hunter, noiseOf, PACES, sightRange, type Mood, type Senses } from '../src/game/city/hunt/hunter';
import { Ground, OPEN, TRACK, type WalkFile } from '../src/game/city/hunt/nav';
import { STEP, tune, type Mood as Tune } from '../src/game/city/hunt/music';
import { DOOR, Story } from '../src/game/city/hunt/story';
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

describe('the story', () => {
  /** Plays on where they stand for so many seconds; what happened, by name. */
  const on = (s: Story, seconds: number, player: Pt, mood: Mood | null): string[] => {
    const out: string[] = [];
    for (let t = 0; t < seconds; t += DT) for (const b of s.update(DT, { player, mood, up: true })) out.push(b.do === 'message' ? b.id : b.do);
    return out;
  };

  test('ends at the church door, off the tracks, and goes there by way of the hunt', () => {
    expect(ground.kind(...DOOR)).toBe(OPEN);
    for (let a = 0; a < 6.3; a += 0.4) expect(ground.kind(DOOR[0] + Math.cos(a) * 4, DOOR[1] + Math.sin(a) * 4)).not.toBe(TRACK);
    const s = new Story();
    expect(on(s, 3, [66, -290], null)).toContain('start');
    expect(on(s, 1, PICKUP, null)).toEqual(expect.arrayContaining(['picked', 'appear', 'checkpoint']));
    expect(on(s, 20, [150, -330], 'stalk')).toContain('follow');
    expect(on(s, 1, [250, -360], 'stalk')).toContain('chase');
    expect(on(s, 30, PLACES.Brunnsparken, 'search')).toContain('checkpoint');
    expect(on(s, 1, DOOR, 'stalk')).toContain('label');
    expect(s.target).toBeNull();
  });

  /** From the parcel on, looking at the one behind or not. */
  const look = (s: Story, seconds: number, sees: boolean, near = 25): string[] => {
    const out: string[] = [];
    for (let t = 0; t < seconds; t += DT) for (const b of s.update(DT, { player: [150, -330], mood: 'stalk', up: true, sees, near })) out.push(b.do === 'message' ? b.id : b.do);
    return out;
  };

  test('answers who turns round: seen, gone, nearer, and only then hunted', () => {
    const s = new Story();
    on(s, 1, PICKUP, null);
    // Before the warning a look back is only that.
    expect(look(s, 5, true)).not.toContain('turned');
    expect(look(s, 22, false)).toContain('follow');
    const first = look(s, 6, true);
    // The look itself, and what is said about it once the street makes a sound again.
    expect(first).toEqual(['turned', 'turned']);
    expect(look(s, 2, false)).toContain('gone');
    const second = look(s, 2, true);
    expect(second).toContain('nearer');
    expect(second).not.toContain('chase');
    expect(look(s, 30, false)).toContain('chase');
  });

  test('lets who walks up to them hear it, once', () => {
    const s = new Story();
    on(s, 1, PICKUP, null);
    look(s, 26, false);
    look(s, 4, true);
    const up = look(s, 6, true, 2.5);
    expect(up.filter((b) => b === 'whisper').length).toBe(1);
    expect(up).toContain('gone');
    expect(s.heard).toBe(true);
  });

  test('gives up on who is killed three times, and lets them try again', () => {
    const s = new Story();
    s.died();
    s.died();
    expect(s.died().map((b) => b.do)).toContain('lose');
    expect(s.chapter).toBe('lost');
    s.retry();
    expect(s.chapter).toBe('hunted');
    expect(s.target).toEqual(DOOR);
  });
});

describe('the music', () => {
  const steps = (m: Tune, bars = 8) => Array.from({ length: bars * 16 }, (_, n) => tune(m, n));
  test('is silent when it should be, sparse in the street, and busy when it is run from', () => {
    const busy = (m: Tune) => steps(m).flat().length / (8 * 16 * STEP[m]);
    expect(steps('hush').flat()).toEqual([]);
    expect(busy('dread')).toBeLessThan(0.5);
    expect(busy('near')).toBeGreaterThan(busy('dread'));
    expect(busy('chase')).toBeGreaterThan(busy('near') * 2);
    for (const m of Object.keys(STEP) as Tune[]) for (const n of steps(m).flat()) { expect(n.volume).toBeLessThan(0.4); if ('f' in n) { expect(n.f).toBeGreaterThan(30); expect(n.f).toBeLessThan(1200); } }
  });
});

describe('the words', () => {
  test('are the same in both languages, and end the story the same ways', () => {
    const keys = (o: object, at = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${at}${k}.`) : [`${at}${k}`]));
    expect(keys(en.jakt).sort()).toEqual(keys(sv.jakt).sort());
    // Three things to do with the parcel, and six ways to end the night: what was done, and whether one answers.
    expect([sv.jakt.said.length, sv.jakt.comes.length]).toEqual([3, 3]);
    expect(sv.jakt.ends.length).toBe(ENDS);
    expect(new Set(sv.jakt.ends.map((e) => e.title)).size).toBe(ENDS);
    expect(JSON.stringify(sv.jakt) + JSON.stringify(en.jakt)).not.toContain('\u2014');
  });
});

describe('the shadow a street lamp throws', () => {
  test('is longer the further from the lamp and the taller, and nothing at the feet', () => {
    expect(thrown(4, 0)).toBe(0);
    expect(thrown(8, 1.8)).toBeGreaterThan(thrown(4, 1.8));
    expect(thrown(4, 1.8)).toBeGreaterThan(thrown(4, 1));
    // Straight from the lamp, over the head, to the ground: like triangles.
    expect(thrown(5.1 - 1.7, 1.7)).toBeCloseTo(1.7, 5);
  });
  test('stays finite for what is as high as the lamp', () => {
    expect(thrown(6, LAMP_H)).toBeLessThan(20);
    expect(thrown(6, 40)).toBe(thrown(6, LAMP_H));
  });
});

test('in a crowd only the nearest throw shadows, and all of them again once it thins', () => {
  const lamps = new Lamps(13, 4, () => ({ x: 0, z: 0, level: 1 }));
  const frame = (n: number) => { lamps.turn(1 / 60); return Array.from({ length: n }, (_, i) => lamps.at(i, 0, i * 0.7)).filter(Boolean).length; };
  for (let i = 0; i < 60; i++) frame(16);
  const counts = Array.from({ length: 60 }, () => frame(16));
  // And settles there: not one more every other moment.
  expect(Math.max(...counts)).toBeLessThanOrEqual(4);
  expect(lamps.at(0, 0, 0)).not.toBeNull();
  for (let i = 0; i < 400; i++) frame(3);
  expect(frame(3)).toBe(3);
});
