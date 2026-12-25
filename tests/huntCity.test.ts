import { describe, expect, test } from 'bun:test';
import { Ground, type WalkFile } from '../src/game/city/hunt/nav';
import { KINDS, mixOf, pick, type Kind } from '../src/game/city/hunt/kinds';
import { better, Score } from '../src/game/city/hunt/score';
import { TASKS, Tasks } from '../src/game/city/hunt/tasks';
import { Undead, type Senses } from '../src/game/city/hunt/undead';
import { Wounds } from '../src/game/city/hunt/impact';

const senses = (more: Partial<Senses> = {}): Senses => ({ x: 0, z: 0, yaw: 0, player: [0, 10], sight: true, light: 1, sneaking: false, turn: true, crawling: false, called: false, ...more });
/** Walks one about by itself for so many seconds. */
const walk = (u: Undead, seconds: number, s: Senses) => { for (let i = 0; i < seconds * 30; i++) { const go = u.think(1 / 30, s); if (!go) continue; const dx = go.to[0] - s.x, dz = go.to[1] - s.z, d = Math.hypot(dx, dz); if (d > go.near) { s.x += (dx / d) * go.speed / 30; s.z += (dz / d) * go.speed / 30; s.yaw = Math.atan2(dx, dz); } } return s; };

describe('in between the houses', () => {
  // Open but for a block with a gap in it a meter wide, which the map does not know.
  const kinds = new Uint8Array(400).fill(1);
  for (let i = 5; i < 15; i++) for (let j = 5; j < 15; j++) kinds[i * 20 + j] = 0;
  const g = new Ground({ x0: 0, z0: 0, w: 20, h: 20, runs: '', points: [], drive: [] }, kinds);
  test('beside a wall is right, and farther in is not', () => {
    expect(g.astray(3.5, 10)).toBe(false);
    expect(g.astray(5.4, 10)).toBe(false);
    expect(g.astray(6.6, 10)).toBe(true);
    expect(g.astray(10, 10)).toBe(true);
  });
  test('off the map there is nothing to be sure of', () => {
    expect(g.astray(-3, 10)).toBe(false);
    expect(g.astray(25, 25)).toBe(false);
  });
});

describe('the kinds', () => {
  test('one light blow more or less: the runner falls to what the plain one stands, and the heavy to neither', () => {
    const takes = (kind: Kind) => { const w = new Wounds(KINDS[kind].takes); let n = 0; while (!w.dead && n < 20) { w.take('head', 45, 'light'); n++; } return n; };
    expect(takes('runner')).toBe(2);
    expect(takes('plain')).toBe(3);
    expect(takes('heavy')).toBeGreaterThanOrEqual(5);
  });
  test('never more than there may be of each', () => {
    for (const few of [false, true]) {
      const up: Kind[] = [];
      for (let i = 0; i < 400; i++) up.push(pick(mixOf('free', 4), up, few, (i * 0.137) % 1));
      for (const k of ['runner', 'heavy', 'caller'] as Kind[]) expect(up.filter((u) => u === k).length).toBe(KINDS[k][few ? 'few' : 'most']);
    }
  });
  test('only plain ones to begin with, and the caller last', () => {
    expect(mixOf('first', 0)).toEqual({});
    expect(mixOf('wave', 1).caller).toBeUndefined();
    expect(mixOf('wave', 3).caller).toBeGreaterThan(0);
  });
  test('a caller keeps off, and comes when there is no one to call', () => {
    const u = new Undead(() => 0.5), s = senses({ z: 6, player: [0, 10] });
    u.keeps = [7, 13];
    walk(u, 6, s);
    expect(Math.hypot(s.x, s.z - 10)).toBeGreaterThan(6.8);
    u.keeps = null;
    walk(u, 14, s);
    expect(Math.hypot(s.x, s.z - 10)).toBeLessThan(1.5);
  });
});

describe('a phone that rings', () => {
  test('draws one that was after the player, and lets it go again', () => {
    const u = new Undead(() => 0.5), s = senses();
    walk(u, 0.5, s);
    expect(u.mood).toBe('hunts');
    for (let i = 0; i < 9; i++) { u.lure([12, 0], 1.7); walk(u, 0.8, s); }
    expect(Math.hypot(s.x - 12, s.z)).toBeLessThan(2);
    // It has lost whom it was after, until it hears them.
    walk(u, 4, s);
    expect(u.drawn).toBe(false);
    u.hear({ at: [0, 10], loud: 40 }, s.x, s.z);
    walk(u, 12, s);
    expect(u.mood).toBe('hunts');
    expect(Math.hypot(s.x, s.z - 10)).toBeLessThan(6);
  });
  test('but not one with the player at arm’s length', () => { const u = new Undead(() => 0.5), s = senses({ player: [0, 1.2] }); u.lure([12, 0], 3); walk(u, 0.5, s); expect(u.drawn).toBe(false); expect(u.mood).toBe('hunts'); });
  test('even when they are all called', () => { const u = new Undead(() => 0.5), s = senses({ called: true }); u.lure([12, 0], 5); walk(u, 4, s); expect(s.x).toBeGreaterThan(4); });
});

test('the water lies beside where one walks, never where one does, and there is much of it', async () => {
  const g = new Ground((await Bun.file('src/game/city/hunt/walk.json').json()) as WalkFile);
  expect(g.wet(33.5, -438.5)).toBe(false);
  g.flood(((await Bun.file('src/game/city/hunt/water.json').json()) as { runs: string }).runs);
  let wet = 0, both = 0, quay = 0;
  for (let c = 0; c < g.kinds.length; c++) { const [x, z] = g.at(c); if (!g.wet(x, z)) continue; wet++; if (g.open(x, z)) both++; if (g.open(x + 1, z) || g.open(x - 1, z) || g.open(x, z + 1) || g.open(x, z - 1)) quay++; }
  expect(both).toBe(0);
  expect(wet).toBeGreaterThan(15000);
  expect(quay).toBeGreaterThan(1500);
});

describe('what a stretch was worth', () => {
  const run = (seconds: number, harm: number, tried: number, met: number, deaths = 0) => { const s = new Score(); s.to('brunn'); s.update(seconds); s.hurt(harm); for (let i = 0; i < tried; i++) { s.struck(); if (i < met) s.hit(); } for (let i = 0; i < deaths; i++) s.died(); return s.to('station')!; };
  test('quick, whole and sure is an A; slow, hurt and wild an E', () => { expect(run(60, 5, 10, 9).grade).toBe('A'); expect(run(300, 90, 20, 3).grade).toBe('E'); });
  test('each thing counts, and each death', () => { expect(run(60, 30, 10, 9).grade).toBe('B'); expect(run(60, 30, 10, 5).grade).toBe('C'); expect(run(60, 5, 10, 9, 1).grade).toBe('B'); });
  test('no aim is held against one who never struck', () => { const r = run(60, 0, 0, 0); expect(r.aim).toBeNull(); expect(r.grade).toBe('A'); });
  test('the same stretch is only ended once', () => { const s = new Score(); expect(s.to('brunn')).toBeNull(); expect(s.to('brunn')).toBeNull(); expect(s.to(null)!.leg).toBe('brunn'); expect(s.to(null)).toBeNull(); expect(better('A', 'B') && !better('B', 'B') && better('E', undefined)).toBe(true); });
});

describe('the small things to do', () => {
  test('only those that can be done here, never the same twice running, and shots only with a pistol', () => {
    let k = 0;
    const t = new Tasks(() => (k = (k + 0.37) % 1)), seen: string[] = [];
    for (let i = 0; i < 60; i++) { t.offer(true, false); const id = t.now!; expect(TASKS[id].hall && id !== 'head').toBe(true); expect(id).not.toBe(seen.at(-1)); seen.push(id); t.begin(); for (let n = 0; n < 5 && t.now; n++) { t.parried(); t.died(id as never); t.round(); } expect(t.now).toBeNull(); }
    expect(t.done).toBe(60);
  });
  test('a scratch spoils the round, and the next is another try', () => { const t = new Tasks(() => 0.999); t.offer(false, true); expect(t.now).toBe('unhurt'); t.begin(); t.hurt(); expect(t.round()).toBe(false); t.begin(); expect(t.round()).toBe(true); });
  test('one that needs the street gives way to another in the hall', () => { const t = new Tasks(() => 0); t.offer(false, true); expect(t.now).toBe('car'); expect(t.offer(true, true)).toBe(true); expect(TASKS[t.now!].hall).toBe(true); });
});
