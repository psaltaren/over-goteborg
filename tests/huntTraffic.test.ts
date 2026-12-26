import { describe, expect, test } from 'bun:test';
import { inFootprint, type Footprint } from '../src/game/city/aside';
import { Ground, SHUT, TRACK, type WalkFile } from '../src/game/city/hunt/nav';
import { minding } from '../src/game/city/hunt/crowd';
import { Walker } from '../src/game/city/hunt/walker';
import { Driving, STRETCH, Streets, Traffic, type World } from '../src/game/city/hunt/traffic';
import { CALL, COOL, Wanted, Witness } from '../src/game/city/hunt/wanted';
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

  test('cross the tram tracks, and never run along them', () => {
    const { ground } = streets;
    let along = 0;
    for (const { from, to } of streets.lanes) {
      const d = Math.hypot(to[0] - from[0], to[1] - from[1]), dx = (to[0] - from[0]) / d, dz = (to[1] - from[1]) / d;
      for (let s = 0; s < d; s++) if ([-10, -5, 0, 5, 10].every((k) => ground.kind(from[0] + dx * (s + k), from[1] + dz * (s + k)) === TRACK)) along++;
    }
    expect(along).toBeLessThan(12);
  });

  test('turn back only clear of the tracks', () => {
    const { lanes, ground } = streets;
    const turns = lanes.flatMap((l) => l.next.map((j) => [l, lanes[j]] as const)).filter(([l, o]) => {
      const u = [l.to[0] - l.from[0], l.to[1] - l.from[1]], v = [o.to[0] - o.from[0], o.to[1] - o.from[1]];
      return (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1])) < -0.8;
    });
    expect(turns.length).toBeGreaterThan(0);
    expect(turns.filter(([l, o]) => ground.kind(...l.to) === TRACK || ground.kind(...o.from) === TRACK).map(([l]) => l.to)).toEqual([]);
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

describe('the cars where the tracks bend', () => {
  /** Two of the ways the trams take by Brunnsparken, as they were seen to go. */
  const WAYS: Array<[number, number][]> = [
    [[340, -420], [399, -420], [408, -420.5], [414, -423], [420, -428], [424, -433], [427, -439], [429, -447], [429, -462], [432, -475], [432, -520]],
    [[405, -330], [411, -366], [420, -371], [425, -380], [429, -393], [430, -400], [434, -408], [441, -414], [450, -417], [500, -417]],
  ];
  const along = (way: [number, number][], s: number): { x: number; z: number; dx: number; dz: number } | null => {
    for (let i = 1; i < way.length; i++) {
      const [ax, az] = way[i - 1], [bx, bz] = way[i], d = Math.hypot(bx - ax, bz - az);
      if (s <= d && s >= 0) return { x: ax + ((bx - ax) * s) / d, z: az + ((bz - az) * s) / d, dx: (bx - ax) / d, dz: (bz - az) / d };
      s -= d;
    }
    return null;
  };

  test('do not drive into the side of a tram that turns', () => {
    let hits = 0, longest = 0, crossed = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const t = new Traffic(streets, 14, chance(seed * 331)), w = world(415, -420, { visible: () => true });
      const on = new Set<string>(), was = new Map<number, number>();
      for (let s = 0; s < 300; s += DT) {
        w.trams = WAYS.flatMap((way, k) => {
          const v = 3 + k, front = ((s + k * 13 + seed * 5) * v) % 260;
          const sections = [4, 12, 20].flatMap((back): Footprint[] => { const at = along(way, front - back); return at ? [{ ...at, hl: 4, hw: 1.3 }] : []; });
          const ahead = Array.from({ length: 12 }, (_, i) => along(way, front + (i + 0.5) * STRETCH)).flatMap((at): Footprint[] => (at ? [{ ...at, hl: STRETCH / 2, hw: 1.3 }] : []));
          return sections.length ? [{ sections, speed: v, way: ahead }] : [];
        });
        t.update(DT, w);
        for (const c of t.cars) {
          longest = Math.max(longest, c.still);
          const k = streets.ground.kind(c.x, c.z);
          if (k === TRACK && was.get(c.id) !== TRACK) crossed++;
          was.set(c.id, k);
          // A tram that comes out of nothing at the end of its way is nobody's fault.
          if (Math.hypot(c.x - 425, c.z + 420) < 45 && w.trams.some((r) => r.sections.some((f) => corners(c.foot).some(([x, z]) => inFootprint(f, x, z, -0.1))))) on.add(`${c.id} ${Math.floor(s / 10)}`);
        }
      }
      hits += on.size;
    }
    expect(crossed).toBeGreaterThan(200);
    expect(hits).toBe(0);
    expect(longest).toBeLessThan(60);
  }, 30_000);
});

describe('people by the tracks', () => {
  const open = { open: () => true, clear: () => true, nearest: () => 0, at: () => [0, 0], path: (_x: number, _z: number, x: number, z: number) => [[x, z]] } as unknown as Ground;
  /** Someone on their way over a track at x = 0, with a tram on it coming from `far` meters off, 11 m/s, along +z. */
  const cross = (start: number, far: number, pace: number) => {
    const w = new Walker(open, start, 0), f: Footprint = { x: 0, z: -far - 15, dx: 0, dz: 1, hl: 15, hw: 1.3 }, trams = [{ sections: [f], speed: 11 }];
    let hit = false, over = 0;
    for (let s = 0; s < 30 && !over; s += DT) {
      f.z += 11 * DT;
      if (!minding(DT, w, trams, () => true) && w.go(DT, [8, 0], pace)) over = s;
      hit ||= inFootprint(f, w.x, w.z, 0.25);
    }
    return { hit, over };
  };

  test('wait for a tram that comes, or get out of its way, and then go on', () => {
    for (const start of [-8, -5, -3, -1.5, 0, 1]) for (const far of [12, 20, 30, 45]) for (const pace of [1.2, 4.6]) {
      const { hit, over } = cross(start, far, pace);
      expect([start, far, pace, hit]).toEqual([start, far, pace, false]);
      expect(over).toBeGreaterThan(0);
    }
  });
});

describe('the cars nose to nose', () => {
  test('do not hold up the street west of Centralen', () => {
    for (let seed = 1; seed <= 32; seed++) {
      const t = new Traffic(streets, 10, chance(seed * 997)), w = world(66, -306, { visible: () => true });
      let longest = 0, through = 0;
      for (let s = 0; s < 300; s += DT) {
        t.update(DT, w);
        for (const c of t.cars) {
          longest = Math.max(longest, c.still);
          // Nor by driving through the one that waits ahead in the same line.
          for (const o of t.cars) if (o.id > c.id && Math.cos(o.yaw - c.yaw) > 0.9 && Math.hypot(o.x - c.x, o.z - c.z) < 2.5) through++;
        }
      }
      expect(through).toBe(0);
      // What the game itself counts as standing fast.
      expect(longest).toBeLessThan(25);
    }
    // Hours of traffic in one go: more than bun's five seconds when the computer has other things to do.
  }, 30_000);
});

describe('someone who stands in the street', () => {
  test('is driven round, and not over', () => {
    // Before the station, where the evening begins.
    const t = new Traffic(streets, 14, chance(3)), w = world(66, -306, { souls: [{ x: 66, z: -306, seen: 1 }], visible: () => true });
    let near = Infinity, longest = 0, by = 0;
    const was = new Map<number, boolean>();
    for (let s = 0; s < 300; s += DT) {
      t.update(DT, w);
      for (const c of t.cars) {
        longest = Math.max(longest, c.still);
        near = Math.min(near, Math.max(0, Math.hypot(c.x - 66, c.z + 306)));
        const far = Math.hypot(c.x - 66, c.z + 306) > 8, west = c.x > 66;
        if (far && was.has(c.id) && was.get(c.id) !== west && Math.hypot(c.x - 66, c.z + 306) < 14) by++;
        if (far) was.set(c.id, west);
      }
    }
    expect(by).toBeGreaterThan(4);
    expect(near).toBeGreaterThan(1.5);
    expect(longest).toBeLessThan(25);
  });
});

describe('cars left at the kerb', () => {
  test('stand out of the way: off the lanes, the rails and the walls, and the street goes on past them', () => {
    const t = new Traffic(streets, 10, chance(5)), w = world(700, -540);
    t.kerbs = 8;
    let longest = 0;
    for (let s = 0; s < 120; s += DT) { t.update(DT, w); for (const c of t.cars) if (!c.kerb) longest = Math.max(longest, c.still); }
    const stood = t.cars.filter((c) => c.kerb);
    expect(stood.length).toBe(8);
    for (const c of stood) for (const [x, z] of corners(c.foot, 1)) expect([SHUT, TRACK]).not.toContain(streets.ground.kind(x, z));
    expect(t.cars.length - stood.length).toBe(10);
    expect(longest).toBeLessThan(25);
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
  test('want one more for each thing they hear of that counts for enough, three at most, and tire', () => {
    const w = new Wanted();
    expect(w.report('hit')).toBe(true);
    expect(w.stars).toBe(1);
    // One more small thing is not yet another star; the next is.
    expect(w.report('theft')).toBe(false);
    expect(w.report('hit')).toBe(true);
    expect(w.stars).toBe(2);
    w.report('police');
    expect(w.stars).toBe(3);
    w.report('police', 'police', 'police');
    expect(w.stars).toBe(3);
    expect(w.update(COOL - 1, false)).toBe(false);
    w.update(0.1, true);
    expect(w.update(COOL - 1, false)).toBe(false);
    expect(w.update(2, false)).toBe(true);
    expect(w.stars).toBe(0);
  }, 30000);

  test('the same shots, or two under the same car, are one thing', () => {
    const w = new Wanted();
    expect([w.fresh('shots'), w.fresh('shots'), w.fresh('ran over'), w.fresh('ran over'), w.fresh('hit'), w.fresh('hit')]).toEqual([true, false, true, false, true, true]);
    w.update(8, false);
    expect(w.fresh('shots')).toBe(true);
  });

  test('nothing is known until someone has rung, and what happens meanwhile is told as well', () => {
    const w = new Witness<string>();
    w.tell(null, 'hit');
    expect(w.update(CALL * 2, true)).toBe(null);
    w.tell('her', 'hit');
    expect(w.update(CALL - 0.5, true)).toBe(null);
    w.tell('him', 'ran over');
    expect(w.who).toBe('her');
    expect(w.update(1, true)).toEqual(['hit', 'ran over']);
    expect(w.who).toBe(null);
    w.tell('her', 'theft');
    expect(w.update(1, false)).toEqual([]);
    expect(w.update(CALL * 2, true)).toBe(null);
  });
});
