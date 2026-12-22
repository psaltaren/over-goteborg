import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import type { Vector2 } from 'three';
import facit from './data/real-roofs.json';
import signFile from '../src/game/city/osm/signs.json';
import { cityTiles, toGame, type Pt } from '../src/game/city/geo';
import { houseSteps, ringOf } from '../src/game/city/real/build';
import { LETTERING, LOOKS } from '../src/game/city/real/looks';
import { SIGHTS } from '../src/game/city/real/sights';
import { DREAM, KIOSK } from '../src/game/city/real/square';
import { unpack, type TileFile } from '../src/game/city/tiles';
import type { Physics } from '../src/game/physics';
import { Section } from '../src/game/world/section';

const DIR = 'src/game/city/osm/tiles';
const files = readdirSync(DIR).map((f) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) as TileFile);
interface Wall { a: Vector2; b: Vector2; len: number; from: number; eaves: number; top: number; ground: boolean; house: number; part: number }
const walls: Wall[] = files.flatMap((f) => (f.houses ?? []).flatMap((h) => h.parts.flatMap((p) => {
  const ring = ringOf(p, ...f.middle);
  return ring.map((a, i) => ({ a, b: ring[(i + 1) % ring.length], len: a.distanceTo(ring[(i + 1) % ring.length]), from: p.b[i] / 10, eaves: p.e / 10, top: p.t / 10, ground: p.m === 0, house: h.id, part: p.id }));
})));
const off = ([x, z]: Pt, a: { x: number; y: number }, b: { x: number; y: number }) => {
  const [ex, ez] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.y) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(x - a.x - t * ex, z - a.y - t * ez);
};

/** The surveyed edges along a wall: parallel to it and beside it. Their kinds: level (0), sloping (1), the end of a sloping one (2). */
function along(w: Wall): Array<{ d: number; h: number; kind: number }> {
  const [dx, dz] = [(w.b.x - w.a.x) / w.len, (w.b.y - w.a.y) / w.len];
  return (facit.edges as number[][]).flatMap(([x0, z0, x1, z1, h, kind]) => {
    const el = Math.hypot(x1 - x0, z1 - z0);
    if (Math.abs((x1 - x0) * dz - (z1 - z0) * dx) / el > 0.08) return [];
    const d = Math.min(off([(x0 + x1) / 2, (z0 + z1) / 2], w.a, w.b), off([(w.a.x + w.b.x) / 2, (w.a.y + w.b.y) / 2], { x: x0, y: z0 }, { x: x1, y: z1 }));
    // A tall house's wall behind a low one in front of it is not the low one's.
    return d < 3 && !(d > 2 && h > w.top + 6) ? [{ d, h, kind }] : [];
  });
}

/** A tower's edge over a lower wall in the same line: some other wall stands right there and is that high. */
const others = (w: Wall, e: { h: number }) => e.h > w.top + 6 && walls.some((v) => v.part !== w.part && Math.abs(v.eaves - e.h) < 1 && off([(v.a.x + v.b.x) / 2, (v.a.y + v.b.y) / 2], w.a, w.b) < 1);

/** Every house's ring, the plain ones too: a wall with one of them right outside is a party wall, not on a street. */
const rings: Pt[][] = files.flatMap((f) => [
  ...f.buildings.map((b) => unpack(b as number[], 3, (b.length - 3) / 2).map(([x, z]) => [x + f.middle[0], z + f.middle[1]] as Pt)),
  ...(f.houses ?? []).flatMap((h) => h.parts.filter((p) => !p.m && p.e > 20).map((p) => ringOf(p, ...f.middle).map((v) => [v.x, v.y] as Pt))),
]);
function onStreet(w: Wall): boolean {
  const [x, z] = [(w.a.x + w.b.x) / 2 - ((w.b.y - w.a.y) / w.len) * 1.6, (w.a.y + w.b.y) / 2 + ((w.b.x - w.a.x) / w.len) * 1.6];
  return !rings.some((r) => {
    let inside = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside;
    return inside;
  });
}

/** A street runs along it, near enough to see it from: not a yard's wall. */
const roads = files.flatMap((f) => f.roads.flatMap((r) => {
  const line = unpack(r, 3, (r.length - 3) / 2).map(([x, z]) => [x + f.middle[0], z + f.middle[1]] as Pt);
  return line.slice(1).map((b, i) => ({ a: line[i], b, half: r[1] / 20 }));
}));
function seen(w: Wall): boolean {
  const [nx, nz] = [-(w.b.y - w.a.y) / w.len, (w.b.x - w.a.x) / w.len], [x, z] = [(w.a.x + w.b.x) / 2, (w.a.y + w.b.y) / 2];
  return [3, 6, 9, 12, 16, 20].some((d) => roads.some((r) => off([x + nx * d, z + nz * d], { x: r.a[0], y: r.a[1] }, { x: r.b[0], y: r.b[1] }) < r.half + 1));
}

describe('the houses from Centralstationen to Domkyrkan', () => {
  // The long walls that stand on the street and are surveyed.
  const streets = walls.filter((w) => w.ground && w.eaves > 2 && w.from === 0 && w.len >= 8 && along(w).some((e) => e.kind < 2) && onStreet(w) && seen(w));

  test('stand within half a meter of the city\'s own survey', () => {
    expect(streets.length).toBeGreaterThan(150);
    const wrong = streets.filter((w) => Math.min(...along(w).filter((e) => e.kind < 2).map((e) => e.d)) > 0.5);
    expect(wrong.map((w) => `${w.house}/${w.part} ${Math.min(...along(w).filter((e) => e.kind < 2).map((e) => e.d)).toFixed(2)} m, ${w.len.toFixed(0)} long at ${w.a.x.toFixed(0)}, ${w.a.y.toFixed(0)}`)).toEqual([]);
  });

  test('are within a meter of their measured height', () => {
    // Any height from the eaves to the top is the roof's: its edges are surveyed at both.
    const miss = (w: Wall) => Math.min(...along(w).filter((e) => e.d <= 0.8 && !e.kind && !others(w, e)).map((e) => (e.h < w.eaves ? w.eaves - e.h : Math.max(0, e.h - w.top))));
    const wrong = streets.filter((w) => miss(w) > 1 && miss(w) < Infinity);
    expect(streets.filter((w) => miss(w) < Infinity).length).toBeGreaterThan(110);
    expect(wrong.map((w) => `${w.house}/${w.part} ${miss(w).toFixed(1)} m, drawn ${w.eaves} to ${w.top}, ${w.len.toFixed(0)} long at ${w.a.x.toFixed(0)}, ${w.a.y.toFixed(0)}; measured ${along(w).map((e) => `${e.h}@${e.d.toFixed(1)}`).join(' ')}`)).toEqual([]);
  });

  test('have their eaves where the survey has an edge, not only their tops', () => {
    // Ströms stood 3.5 m too low with its eaves' edge taken for the roof's top: one long edge along the street is at the eaves.
    const parts = new Map<number, Wall[]>();
    for (const w of streets) parts.set(w.part, [...(parts.get(w.part) ?? []), w]);
    const wrong = [...parts].flatMap(([id, ws]) => {
      const near = ws.flatMap((w) => along(w).filter((e) => e.d <= 0.8 && e.kind !== 1 && !others(w, e))), { eaves, top } = ws[0];
      // The end of a sloping edge may be an attic's: from the eaves to the top will do for it, if no level one says better.
      const level = near.filter((e) => !e.kind), heights = (level.length ? level : near).map((e) => e.h);
      return heights.length && Math.min(...heights.map((h) => (level.length || h < eaves ? Math.abs(h - eaves) : Math.max(0, h - top)))) > 1 ? [`${ws[0].house}/${id} eaves ${ws[0].eaves}, top ${ws[0].top}; measured ${heights.join(' ')}`] : [];
    });
    expect(wrong).toEqual([]);
  });

  test('have their own storeys, not only the verandas in front of them', () => {
    // The station's two wings, surveyed at 8.2 m, with a roof over the pavement at 4.5 m on the same line.
    for (const id of [1561674704, 1561674705]) expect(walls.find((w) => w.part === id)!.eaves, `${id}`).toBeCloseTo(8.2, 0);
  });

  test('can none of them be walked into', () => {
    for (const { key, rect } of cityTiles()) {
      const f = JSON.parse(readFileSync(`${DIR}/${key}.json`, 'utf8')) as TileFile;
      if (!f.houses?.length) continue;
      let solid = 0;
      const physics = { turnedBox: () => (solid++, {}) } as unknown as Physics;
      const steps = houseSteps(new Section('t', [0, 0, 0], true, true), physics, f.houses, (rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2, false, null);
      while (!steps.next().done) { /* Built to the end. */ }
      const should = f.houses.flatMap((h) => h.parts.flatMap((p) => (p.m ? [] : ringOf(p, 0, 0).filter((a, i, r) => a.distanceTo(r[(i + 1) % r.length]) >= 0.05 && p.b[i] < 30)))).length;
      expect(solid, key).toBe(should);
      expect(solid).toBeGreaterThan(0);
    }
  });

  test('have the ones a photograph was looked at for by their own looks', () => {
    const drawn = new Set(walls.flatMap((w) => [w.house, w.part]));
    expect(Object.keys(LOOKS).map(Number).filter((id) => !drawn.has(id))).toEqual([]);
  });
});

test('every name hangs on a wall, facing out from it', () => {
  const on = (x: number, z: number) => walls.some((w) => off([x, z], w.a, w.b) < 0.1);
  for (const [name, x, z, nx, nz] of signFile.signs as Array<[string, number, number, number, number]>) {
    expect(on(x, z), name).toBe(true);
    expect(Math.hypot(nx, nz), name).toBeCloseTo(1, 1);
  }
  expect(signFile.letters.length).toBe(LETTERING.length);
  signFile.letters.forEach(([ax, az, bx, bz], i) => expect(on((ax + bx) / 2, (az + bz) / 2), LETTERING[i].text).toBe(true));
});

test('the kiosk and "Dröm" stand on the square, where the map has them', () => {
  // OpenStreetMap's node for the kiosk's clock, on the middle of its roof, and the one for the sculpture.
  const near = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  expect(near(KIOSK.at, toGame(57.7080771, 11.9733117))).toBeLessThan(0.5);
  for (const p of DREAM) expect(near(p, toGame(57.7080799, 11.9738721))).toBeLessThan(11);
});

test('the statues and the fountain stand free of the houses, the lanterns on their towers', () => {
  const towers: Record<string, number> = { 'Tyska kyrkan': 1356517608, Domkyrkan: 232120024, 'Skandiahusets torn': 83739565 };
  for (const { name, at } of SIGHTS) {
    const inside = files.flatMap((f) => (f.houses ?? []).flatMap((h) => h.parts.filter((p) => p.m === 0).map((p) => ({ id: p.id, ring: ringOf(p, ...(f.middle as Pt)) }))))
      .filter(({ ring }) => ring.reduce((n, a, i) => { const b = ring[(i + 1) % ring.length]; return n + Number(a.y > at[1] !== b.y > at[1] && at[0] < a.x + ((at[1] - a.y) * (b.x - a.x)) / (b.y - a.y)); }, 0) % 2 === 1).map((p) => p.id);
    if (towers[name]) expect(inside, name).toContain(towers[name]);
    else if (name !== 'Arkadens klocka') expect(inside, name).toEqual([]);
  }
});
