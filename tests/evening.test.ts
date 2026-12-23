import { describe, expect, test } from 'bun:test';
import { PLACES } from '../src/game/city/geo';
import en from '../src/game/i18n/en.json';
import sv from '../src/game/i18n/sv.json';
import trackFile from '../src/game/city/osm/tracks.json';
import { readLinks, type TrackFile } from '../src/game/city/trackData';
import { TrackIndex } from '../src/game/city/trackIndex';
import { TRAM_WIDTH } from '../src/game/layout';
import { clockOf, Delivery, GOAL, LIMIT, PICKUP } from '../src/game/city/evening/delivery';
import { FAST, PUSH, Scooter, TOP, Turbo } from '../src/game/city/evening/scooter';
import { FACADES, SHOPS } from '../src/game/city/evening/style';

const DT = 1 / 60;
/** Drives for a while, the look turned with it as the player's is. */
function drive(s: Scooter, seconds: number, forward: number, side: number, yaw = s.heading): number {
  for (let t = 0; t < seconds; t += DT) yaw += s.drive(DT, forward, side, yaw);
  return yaw;
}

describe('the scooter', () => {
  test('never goes faster than 20 km/h, and gets there in under three seconds', () => {
    const s = new Scooter();
    drive(s, 3, 1, 0);
    expect(s.speed).toBeCloseTo(TOP, 5);
    drive(s, 5, 1, 0);
    expect(s.speed * 3.6).toBeLessThanOrEqual(20.0001);
  });

  test('goes twice as fast for a few seconds with a turbo, then has to wait for it, and is never faster without', () => {
    const turbo = new Turbo(), s = new Scooter(0, turbo);
    const go = (seconds: number, wanted: boolean) => { let top = 0, on = 0; for (let t = 0; t < seconds; t += DT) { turbo.update(DT, wanted); s.drive(DT, 1, 0, 0); top = Math.max(top, s.speed); if (turbo.on) on += DT; } return { top, on }; };
    go(3, false);
    expect(s.speed).toBeCloseTo(TOP, 5);
    const burst = go(4, true);
    expect(burst.top).toBeCloseTo(FAST, 1);
    // Held down all the time it comes back in bursts, not as a new top speed.
    expect(go(60, true).on).toBeLessThan(25);
    go(12, false);
    expect(s.speed).toBeCloseTo(TOP, 5);
    expect(turbo.charge).toBe(1);
  });

  test('brakes to a stand within three meters, and does not back off by itself', () => {
    const s = new Scooter();
    drive(s, 3, 1, 0);
    let far = 0;
    while (s.speed > 0.06 && far < 50) { s.drive(DT, -1, 0, 0); far += s.speed * DT; }
    expect(far).toBeLessThan(3);
    drive(s, 3, 0, 0);
    expect(s.speed).toBe(0);
  });

  test('turns the way the stick is pushed, only while it rolls, and takes a street corner', () => {
    const s = new Scooter();
    drive(s, 1, 0, 1);
    expect(s.heading).toBe(0);
    drive(s, 3, 1, 0);
    // To the right from -z is toward +x: a falling yaw.
    drive(s, 1.2, 1, 1);
    expect(s.heading).toBeLessThan(-1.2);
    expect(s.velocity[0]).toBeGreaterThan(0);
  });

  test('loses its speed into a wall but for a push, to get up a kerb, and turns across the half turn without spinning round', () => {
    const s = new Scooter(3.1);
    drive(s, 3, 1, 0);
    s.met(0);
    expect(s.speed).toBe(PUSH);
    s.speed = 0.5;
    s.met(0);
    expect(s.speed).toBe(0.5);
    s.speed = 3;
    s.drive(DT, 1, 0, -3.1);
    expect(Math.abs(s.heading)).toBeGreaterThan(3.09);
  });
});

describe('the parcel', () => {
  const carrying = (best: number | null = null) => {
    const d = new Delivery(best);
    expect(d.update(DT, ...PICKUP)).toBe('picked');
    return d;
  };

  test('is picked up at Centralstationen and delivered at Domkyrkan, and the best time kept', () => {
    const d = carrying(100);
    expect(d.update(120, 0, 0)).toBeNull();
    expect(d.update(DT, ...GOAL)).toBe('delivered');
    expect(d.took).toBeCloseTo(120, 1);
    expect(d.best).toBe(100);
    const quick = carrying(100);
    quick.update(80, 0, 0);
    quick.update(DT, ...GOAL);
    expect(quick.best).toBeCloseTo(80, 1);
  });

  test('and every message sends one to where the next one lies', () => {
    for (const [lang, at] of [[sv, 'vid Centralstationen'], [en, 'at Centralstationen']] as const) for (const say of [lang.kvall.late, lang.kvall.rung]) expect(say).toContain(at);
  });

  test('is lost when a tram rings, or the time runs out, and a new one lies ready after a while', () => {
    const d = carrying();
    expect(d.rang()).toBe('rung');
    expect(d.rang()).toBeNull();
    expect(d.target).toBeNull();
    d.update(5, 0, 0);
    expect(d.target).toEqual(PICKUP);
    expect(carrying().update(LIMIT + 1, 0, 0)).toBe('late');
  });

  test('can be made in time: the straight way twice over takes less than the limit', () => {
    expect((Math.hypot(GOAL[0] - PICKUP[0], GOAL[1] - PICKUP[1]) * 2) / TOP).toBeLessThan(LIMIT);
  });

  test('lies where no tram rings at whoever fetches it', () => {
    const tracks = new TrackIndex(readLinks(trackFile as unknown as TrackFile));
    // The bell reaches 0.9 m past a tram's side, and one picks it up from 3 m away.
    expect(tracks.distance(...PICKUP)).toBeGreaterThan(TRAM_WIDTH / 2 + 0.9 + 3);
  });

  test('a clock reads as minutes and seconds', () => {
    expect([clockOf(65), clockOf(9.9), clockOf(-1)]).toEqual(['1:05', '0:09', '0:00']);
  });
});

describe('the look', () => {
  test('every height of house has a facade, and no shop a made-up name', () => {
    for (let h = 3; h < 90; h++) expect(FACADES.some((f) => h >= f.from && h <= f.to), `${h} m`).toBe(true);
    for (const s of SHOPS) expect(s).not.toHaveProperty('name');
    expect(SHOPS.filter((s) => s.goods === 'lobby')).toHaveLength(1);
  });
});
