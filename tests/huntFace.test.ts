import { describe, expect, test } from 'bun:test';
import { blinkAt, EYES, headFor, LOOKS, TURN } from '../src/game/city/hunt/face';
import { BESIDE, beside, carries, keeps, reaction, RING } from '../src/game/city/hunt/manners';

describe('a face', () => {
  test('blinks shut and open again, in a third of a second', () => {
    expect(blinkAt(0)).toBe(0);
    expect(Math.max(...Array.from({ length: 60 }, (_, i) => blinkAt(i / 180)))).toBe(1);
    expect(blinkAt(0.3)).toBe(0);
  });

  test('turns after what it looks at, never further than a neck goes, and not at all to what is behind', () => {
    for (let yaw = -3.1; yaw < 3.1; yaw += 0.1) {
      const h = headFor(yaw, yaw / 3);
      expect(Math.abs(h.yaw)).toBeLessThanOrEqual(TURN.yaw);
      expect(Math.abs(h.pitch)).toBeLessThanOrEqual(TURN.pitch);
      if (Math.abs(yaw) > 1.9) expect(h.yaw).toBe(0);
      // Within reach the eyes make up the rest.
      else if (Math.abs(yaw) < TURN.yaw + EYES.yaw) expect(Math.abs(yaw - h.yaw)).toBeLessThanOrEqual(EYES.yaw + 1e-9);
    }
  });

  test('shows a difference between feelings', () => {
    const all = Object.values(LOOKS).map((l) => [l.lid, l.brow, l.tilt, l.jaw]);
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(Math.hypot(...a.map((v, k) => v - b[k]))).toBeGreaterThan(0.25)));
  });
});

describe('people in the street', () => {
  test('have umbrellas only when it rains', () => {
    for (let c = 0; c < 1; c += 0.05) expect(carries(false, c)).not.toBe('umbrella');
    expect(carries(true, 0.2)).toBe('umbrella');
  });

  test('run from a fight beside them, look at one further off, and do not mind one far away', () => {
    expect(reaction(2, true, 0.9)).toBe('flees');
    expect(reaction(10, true, 0.5)).toBe('films');
    expect(reaction(10, false, 0.5)).toBe('watches');
    expect(reaction(RING.sees + 1, true, 0.1)).toBeNull();
    expect([keeps(3), keeps(8), keeps(14)]).toEqual([-1, 0, 1]);
  });

  test('two who walk together end up side by side at the same pace, wherever the second starts', () => {
    for (const [x, z] of [[2, -3], [-1, 1], [0, 0.2]]) {
      const lead = { x: 0, z: 0, yaw: 0.6, speed: 1.3 }, at = { x, z };
      let speed = 0;
      for (let t = 0; t < 12; t += 1 / 30) {
        lead.x += Math.sin(lead.yaw) * 1.3 / 30;
        lead.z += Math.cos(lead.yaw) * 1.3 / 30;
        const b = beside(lead, 1, at.x, at.z), d = Math.hypot(b.to[0] - at.x, b.to[1] - at.z) || 1;
        speed = b.speed;
        at.x += ((b.to[0] - at.x) / d) * speed / 30;
        at.z += ((b.to[1] - at.z) / d) * speed / 30;
      }
      expect(Math.hypot(at.x - lead.x, at.z - lead.z)).toBeCloseTo(BESIDE, 1);
      expect(speed).toBeCloseTo(1.3, 1);
    }
  });
});
