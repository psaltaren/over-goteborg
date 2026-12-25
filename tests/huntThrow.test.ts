import { describe, expect, test } from 'bun:test';
import { Bone, Group } from 'three';
import { blowOf } from '../src/game/city/hunt/crowd';
import type { Person } from '../src/game/city/hunt/person';
import { Ragdoll } from '../src/game/city/hunt/ragdoll';
import { Wear } from '../src/game/city/hunt/wear';
import { Aid, DRESSING, SHOPS } from '../src/game/city/hunt/aid';

/** A figure's joints standing at the origin, with no figure round them. */
export function standing(): Person {
  const root = new Group(), bones = new Map<string, Bone>();
  const add = (name: string, up: string | null, x: number, y: number, z = 0) => {
    const b = new Bone(), parent = up ? bones.get(up)! : root;
    b.name = name;
    parent.add(b);
    parent.updateWorldMatrix(true, false);
    b.position.copy(parent.worldToLocal(b.position.clone().set(x, y, z)));
    bones.set(name, b);
  };
  add('pelvis', null, 0, 0.95); add('spine_01', 'pelvis', 0, 1.05); add('spine_02', 'spine_01', 0, 1.2); add('spine_03', 'spine_02', 0, 1.35); add('neck_01', 'spine_03', 0, 1.48); add('head', 'neck_01', 0, 1.58);
  for (const [s, k] of [['l', 1], ['r', -1]] as const) {
    add(`thigh_${s}`, 'pelvis', 0.1 * k, 0.92); add(`calf_${s}`, `thigh_${s}`, 0.1 * k, 0.5, 0.02); add(`foot_${s}`, `calf_${s}`, 0.1 * k, 0.09);
    add(`upperarm_${s}`, 'spine_03', 0.18 * k, 1.42); add(`lowerarm_${s}`, `upperarm_${s}`, 0.24 * k, 1.15); add(`hand_${s}`, `lowerarm_${s}`, 0.26 * k, 0.9, 0.05);
  }
  return { root, bones, gone: new Set(), lose() {} } as unknown as Person;
}
const KMH = 1 / 3.6;
/** The same tumbles every time. */
function seeded<T>(run: () => T): T { const was = Math.random; let n = 20261223; Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647; try { return run(); } finally { Math.random = was; } }
const foot = { x: 0, z: -2.3, dx: 0, dz: 1, hl: 2.15, hw: 0.9 };

/** Thrown by a car that brakes: how far off it comes to rest, and how high the hips came. */
function thrown(speed: number): { far: number; high: number; seconds: number } {
  const b = blowOf(foot, speed, 0.01, 0, true), d = new Ragdoll(standing(), b, true);
  let high = 0, t = 0;
  for (; t < 20 && (t < 0.5 || d.speed > 0.15); t += 1 / 60) { d.update(1 / 60, { ground: 0, open: () => true, boxes: [] }); high = Math.max(high, d.middleOfHips.y); }
  return { far: d.middleOfHips.z, high, seconds: t };
}
const mean = (speed: number) => seeded(() => { const all = Array.from({ length: 40 }, () => thrown(speed)); return { far: all.reduce((n, r) => n + r.far, 0) / 40, high: all.reduce((n, r) => n + r.high, 0) / 40 }; });

describe('thrown by a car', () => {
  const at = Object.fromEntries([20, 40, 60, 80].map((k) => [k, mean(k * KMH)])) as Record<number, { far: number; high: number }>;
  test('as far as real bodies are, and a fifth more: 20, 40, 60 and 80 km/h', () => {
    console.log(Object.entries(at).map(([k, r]) => `${k}: ${r.far.toFixed(1)} m, hips ${r.high.toFixed(1)} m`).join('   '));
    // Measured on real ones a throw goes as the speed squared over twice 0.66 g.
    for (const k of [40, 60, 80]) { const real = ((k * KMH) ** 2 / (2 * 0.66 * 9.8)) * 1.2; expect(at[k].far).toBeGreaterThan(real * 0.8); expect(at[k].far).toBeLessThan(real * 1.25); }
    expect(at[20].far).toBeLessThan(5);
  });
  test('twice the speed goes about four times as far', () => {
    expect(at[80].far / at[40].far).toBeGreaterThan(3.2);
    expect(at[80].far / at[40].far).toBeLessThan(4.8);
  });
});

describe('under the wheels', () => {
  test('one who lies there is pressed down, and the car passes over rather than pushing them ahead', () => seeded(() => {
    const far: number[] = [];
    for (let n = 0; n < 20; n++) {
      const d = new Ragdoll(standing(), { x: 0, y: 0.2, z: 1, damage: 0, low: false });
      for (let t = 0; t < 3; t += 1 / 60) d.update(1 / 60, { ground: 0, open: () => true, boxes: [] });
      const before = d.middleOfHips.clone();
      // The left wheels aimed at the hips.
      let hits = 0, side = 0;
      for (let z = -8; z < 12; z += 8 / 60) {
        const f = { x: before.x - 0.8, z: before.z + z, dx: 0, dz: 1, hl: 2.15, hw: 0.9 };
        const got = d.crush(f, 8, 0, 1.35, 0.8);
        if (got) { hits++; side = got.side; }
        d.update(1 / 60, { ground: 0, open: () => true, boxes: [{ ...f, car: true, speed: 8 }] });
      }
      expect(hits).toBeGreaterThan(1);
      expect(Math.abs(side)).toBe(1);
      expect(d.middleOfHips.y).toBeLessThan(0.6);
      far.push(d.middleOfHips.distanceTo(before));
    }
    far.sort((a, b) => a - b);
    console.log(`dragged along: ${far.map((m) => m.toFixed(1)).join(' ')}`);
    expect(far[10]).toBeLessThan(3);
    expect(far[19]).toBeLessThan(8);
  }));
});

describe('what a car takes', () => {
  test('it bends, cracks, smokes and stops, in that order', () => {
    const w = new Wear();
    w.crash(2);
    expect(w.life).toBe(100);
    w.crash(9);
    expect(w.bent).toBe(true);
    expect(w.smokes).toBe(false);
    w.crash(9);
    expect(w.smokes).toBe(true);
    expect(w.power).toBeLessThan(1);
    w.crash(12);
    expect(w.dead).toBe(true);
    expect(w.power).toBe(0);
  });
  test('the hardest crash leaves it smoking, the second is the end of it', () => {
    const w = new Wear();
    w.crash(22.5);
    expect(w.dead).toBe(false);
    expect(w.smokes).toBe(true);
    expect(w.bent).toBe(true);
    w.crash(22.5);
    expect(w.dead).toBe(true);
  });
  test('running into bodies wears it down slowly, and it comes to rest on its springs', () => {
    const w = new Wear();
    for (let i = 0; i < 8; i++) w.ran(14);
    expect(w.dead).toBe(false);
    expect(w.blood).toBe(1);
    w.over(12, 1, 1);
    let most = 0;
    for (let t = 0; t < 4; t += 1 / 60) { w.update(1 / 60); most = Math.max(most, Math.abs(w.roll)); }
    expect(most).toBeGreaterThan(0.01);
    expect(most).toBeLessThan(0.15);
    expect(Math.abs(w.roll) + Math.abs(w.heave) + Math.abs(w.pitch)).toBeLessThan(0.002);
  });
});

describe('dressings', () => {
  test('only for whoever needs one, and a shop has another after a while', () => {
    const a = new Aid(), [at] = SHOPS;
    expect(a.update(0.1, at, 100, true)).toBe(0);
    expect(a.update(0.1, at, 50, false)).toBe(0);
    expect(a.update(0.1, at, 50, true)).toBe(DRESSING);
    expect(a.update(0.1, at, 50, true)).toBe(0);
    a.update(121, [0, 0], 50, true);
    expect(a.update(0.1, at, 50, true)).toBe(DRESSING);
  });
  test('some of the dead carry one, more often when it is needed, never more than eight apart', () => {
    let r = 0.2;
    const a = new Aid([], () => r);
    expect(a.killed(1, 2, 90)).toBe(false);
    expect(a.killed(1, 2, 30)).toBe(true);
    r = 0.99;
    let dry = 0;
    while (!a.killed(5, 5, 90)) dry++;
    expect(dry).toBe(7);
    expect(a.update(0.1, [5, 5], 40, true)).toBe(DRESSING);
  });
});
