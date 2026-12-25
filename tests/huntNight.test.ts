import { describe, expect, test } from 'bun:test';
import { Ground, OPEN, type WalkFile } from '../src/game/city/hunt/nav';
import { DEEDS, ENDS, endOf, kept, seen, told, type Tale } from '../src/game/city/hunt/deeds';
import { CAR_AT, Night, roundOf, STATION, WAVES, type NightBeat, type NightScene } from '../src/game/city/hunt/night';
import { PACES, seesAt, Undead, type Senses } from '../src/game/city/hunt/undead';
import { Gun, MAGAZINE } from '../src/game/city/hunt/gun';
import { lasts, swingAt, TIMES, type Blow } from '../src/game/city/hunt/swing';

const scene = (over: Partial<NightScene> = {}): NightScene => ({ player: [690, -560], inside: false, killed: 0, smashed: 0, up: true, ...over });
const run = (n: Night, seconds: number, s: NightScene): NightBeat[] => { const out: NightBeat[] = []; for (let t = 0; t < seconds; t += 0.1) out.push(...n.update(0.1, s)); return out; };
const did = (beats: NightBeat[], what: string) => beats.filter((b) => b.do === what).length;

describe('for whoever falls again and again', () => {
  test('there are fewer of them each time from the second on, and never none', () => {
    const at = (deaths: number) => { const n = new Night(false, 'station', { deed: 'thrown', heard: true }), s = scene(); run(n, 5, s); for (let i = 0; i < deaths; i++) n.died(); run(n, 1, s); return n.want; };
    expect([at(0), at(1)]).toEqual([11, 11]);
    for (let d = 2; d < 6; d++) expect(at(d)).toBeLessThan(at(d - 1));
    expect(at(20)).toBe(at(5));
    expect(at(20)).toBeGreaterThanOrEqual(3);
  });
  test('in the first fight too', () => {
    const n = new Night(), s = scene();
    run(n, 8, s); s.killed = 1; run(n, 1, s);
    expect(n.left).toBe(3);
    n.died();
    expect(n.left).toBe(3);
    n.died();
    expect(n.left).toBe(2);
    for (let i = 0; i < 9; i++) n.died();
    expect(n.left).toBe(1);
  });
  test('and a round for its own sake', () => {
    const n = new Night(), s = scene();
    n.free(); run(n, 5, s);
    const whole = n.left!;
    n.died(); n.died(); n.died();
    expect(n.left).toBeLessThan(whole * 0.6);
  });
});

describe('the night', () => {
  test('goes from the label to one\'s own phone, one goal at a time', () => {
    const n = new Night(), s = scene();
    const first = run(n, 8, s);
    expect([did(first, 'ring'), did(first, 'crowbar'), did(first, 'checkpoint')]).toEqual([1, 1, 1]);
    expect([n.act, n.left, n.target]).toEqual(['first', 1, null]);
    s.killed = 1; run(n, 1, s);
    expect(n.left).toBe(3);
    s.killed = 4; run(n, 1, s);
    expect([n.act, n.target]).toEqual(['brunn', CAR_AT]);
    expect(n.armedWith().map((b) => b.do)).toEqual(['gun', 'checkpoint']);
    expect(n.target).toEqual(STATION);
    run(n, 10, s);
    expect(n.want).toBeGreaterThan(3);
    s.inside = true;
    for (let w = 1; w <= WAVES; w++) {
      const come = run(n, 1, s);
      expect([n.act, n.wave, did(come, 'wave')]).toEqual(['wave', w, 1]);
      // Struck too soon it does nothing for the story.
      s.killed += n.left!;
      expect(did(run(n, 1, s), 'open')).toBe(1);
      expect(n.act).toBe('strike');
      s.smashed = w;
      if (w === WAVES) expect(did(run(n, 1, s), 'silence')).toBe(1);
    }
    expect(did(run(n, 12, s), 'phone')).toBe(1);
    expect(n.want).toBe(0);
  });

  test('killed in a wave one meets it again from its beginning, and fewer of them the third time', () => {
    const n = new Night(false, 'station'), s = scene({ inside: true });
    run(n, 1, s);
    const all = n.left!;
    s.killed = 3; run(n, 0.2, s);
    expect(n.left).toBe(all - 3);
    n.died();
    expect(n.left).toBe(all);
    n.died();
    expect(n.left!).toBeLessThan(all);
    expect(n.left!).toBeGreaterThan(0);
  });

  test('a phone gets fewer of them', () => {
    const lot = (small: boolean) => { const n = new Night(small, 'station'); run(n, 1, scene({ inside: true })); return n.left!; };
    expect(lot(true)).toBeLessThan(lot(false));
  });

  test('for its own sake it grows round by round', () => {
    const n = new Night(), s = scene();
    n.free();
    for (let r = 1; r <= 4; r++) { run(n, 10, s); expect([n.act, n.wave, n.left]).toEqual(['free', r, roundOf(r)]); s.killed += n.left!; expect(run(n, 0.2, s).some((b) => b.do === 'round' && b.n === r)).toBe(true); }
  });
});

describe('what was done with the parcel', () => {
  const tales: Tale[] = DEEDS.flatMap((deed) => [false, true].map((heard) => ({ deed, heard })));
  /** On to the last wave, in the hall. */
  const last = (tale: Tale) => {
    const n = new Night(false, 'station', tale), s = scene({ inside: true }), out: NightBeat[] = [];
    for (let w = 1; w <= WAVES; w++) { out.push(...run(n, 1, s)); if (w === WAVES) break; s.killed += n.left!; run(n, 1, s); s.smashed = w; }
    return { n, s, out };
  };

  test('decides who stands beside one in the last wave', () => {
    const who = Object.fromEntries(tales.map((t) => [`${t.deed}${t.heard ? '+' : ''}`, last(t).n.mira]));
    expect(who).toEqual({ left: 'gone', 'left+': 'here', opened: 'gone', 'opened+': 'here', thrown: 'called', 'thrown+': 'here' });
  });

  test('who is called is freed by the telephone being taken, or by the thing breaking', () => {
    const a = last({ deed: 'thrown', heard: false });
    expect(a.out.filter((b) => b.do === 'mira')).toEqual([{ do: 'mira', now: 'called' }]);
    expect([a.n.freed(), a.n.mira, a.n.freed()]).toEqual([true, 'here', false]);
    const b = last({ deed: 'thrown', heard: false });
    b.s.killed += b.n.left!; run(b.n, 1, b.s); b.s.smashed = WAVES; run(b.n, 1, b.s);
    expect([b.n.act, b.n.mira]).toEqual(['quiet', 'here']);
  });

  test('a line of one\'s own is given, and draws more of them', () => {
    const at = (deed: Tale['deed']) => { const n = new Night(false, 'station', { deed, heard: false }); run(n, 6, scene()); return n.want; };
    expect(at('opened')).toBeGreaterThan(at('left'));
    expect(at('thrown')).toBe(at('left'));
    const given = (deed: Tale['deed']) => did(run(new Night(false, 'call', { deed, heard: false }), 8, scene()), 'line');
    expect(DEEDS.map(given)).toEqual([0, 1, 0]);
  });

  test('every one of the six ends can be come to, and all are kept count of', () => {
    const ends = tales.flatMap((t) => { const mira = last(t).n.mira !== 'gone'; return [endOf(t, mira, true), endOf(t, mira, false)]; });
    expect([...new Set(ends)].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(seen([0, 'x', 9, 3], 3)).toEqual([0, 3]);
    expect(seen(null, ENDS - 1)).toEqual([5]);
  });

  test('is remembered with the place, and as it was kept before', () => {
    for (const t of tales) expect(told(`2${kept(t)}`)).toEqual(t);
    expect([told('1m').deed, told('1').deed]).toEqual(['thrown', 'left']);
  });
});

const senses = (over: Partial<Senses> = {}): Senses => ({ x: 0, z: 0, yaw: 0, player: [0, 10], sight: true, light: 1, sneaking: false, turn: true, crawling: false, called: false, ...over });

describe('those who answered', () => {
  test('come for whom they see, rush the last of it, and have to gather themselves after', () => {
    const u = new Undead(() => 0.5), s = senses();
    let rushed = 0;
    for (let i = 0; i < 1200; i++) { const go = u.think(1 / 60, s); if (go) { s.z += Math.min(go.speed / 60, Math.max(0, 10 - s.z - go.near)); if (go.speed === PACES.rush) rushed++; } }
    expect(u.mood).toBe('hunts');
    expect(10 - s.z).toBeLessThan(1.1);
    expect(rushed / 60).toBeGreaterThan(0.4);
    expect(rushed / 60).toBeLessThan(2);
  });

  test('do not see behind their backs, nor far in the dark, and go to what they hear', () => {
    expect(new Undead().sees(senses({ yaw: Math.PI }))).toBe(false);
    expect(seesAt(0, true)).toBeLessThan(3);
    const u = new Undead(() => 0.5);
    expect(u.hear({ at: [20, 0], loud: 16 }, 0, 0)).toBe(false);
    expect(u.hear({ at: [20, 0], loud: 75 }, 0, 0)).toBe(true);
    expect(u.think(0.1, senses({ sight: false }))?.to[0]).toBeCloseTo(20, 0);
  });

  test('wait their turn a little way off', () => {
    const u = new Undead(() => 0.5), s = senses({ player: [0, 2], turn: false });
    for (let i = 0; i < 60; i++) u.think(1 / 60, s);
    const go = u.think(1 / 60, s)!;
    expect(Math.hypot(go.to[0], go.to[1] - 2)).toBeGreaterThan(2.3);
  });

  test('no two walk alike', () => {
    let k = 0.1;
    const r = () => (k = (k * 7.13 + 0.31) % 1), all = Array.from({ length: 14 }, () => JSON.stringify(new Undead(r).own));
    expect(new Set(all).size).toBe(14);
  });
});

describe('the weapons', () => {
  test('eight shots, a click, and eight more', () => {
    const g = new Gun();
    expect(g.fire()).toBe(false);
    g.give(12);
    expect([g.loaded, g.spare]).toEqual([MAGAZINE, 4]);
    let fired = 0;
    for (let i = 0; i < 300; i++) { if (g.fire()) fired++; g.update(1 / 60, 0); }
    expect(fired).toBe(8);
    expect(g.reload()).toBe(true);
    expect(g.fire()).toBe(false);
    for (let i = 0; i < 100; i++) g.update(1 / 60, 0);
    expect([g.loaded, g.spare]).toEqual([4, 0]);
  });

  test('the hand is steadier standing still, and thrown off by each shot', () => {
    const settle = (speed: number) => { const g = new Gun(); g.give(8); for (let i = 0; i < 120; i++) g.update(1 / 60, speed); return g; };
    expect(settle(0).spread).toBeLessThan(settle(3).spread / 3);
    const g = settle(0), was = g.spread;
    g.fire();
    expect(g.spread).toBeGreaterThan(was * 3);
  });

  test('the bar goes smoothly: no leap from one moment to the next, whatever it is aimed at', () => {
    for (const blow of Object.keys(TIMES) as Blow[]) for (const height of [0.25, 1.1, 1.6]) {
      let was = swingAt(blow, 0, height);
      for (let t = 1 / 240; t < lasts(blow); t += 1 / 240) {
        const now = swingAt(blow, t, height), d = Math.hypot(...now.hand.map((v, i) => v - was.hand[i]));
        expect(d).toBeLessThan(0.09);
        expect(Math.hypot(...now.way)).toBeCloseTo(1, 5);
        was = now;
      }
      expect(TIMES[blow].cut).toBeLessThan(TIMES[blow].wind + 0.1);
    }
  });
});

test('the police car stands clear of tracks, road and walls, near where the goal says, and can be walked to', async () => {
  const ground = new Ground((await Bun.file('src/game/city/hunt/walk.json').json()) as WalkFile), at = ground.berth(...CAR_AT, 4, 45)!;
  expect(at).not.toBeNull();
  expect(Math.hypot(at[0] - CAR_AT[0], at[1] - CAR_AT[1])).toBeLessThan(45);
  for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) if (Math.hypot(a, b) <= 3.5) expect(ground.kind(at[0] + a, at[1] + b)).toBe(OPEN);
  expect(ground.path(690, -560, at[0], at[1])).not.toBeNull();
});
