import { describe, expect, test } from 'bun:test';
import { Habits } from '../src/game/city/hunt/habits';

describe('what the exchange learns', () => {
  test('nothing of a few blows', () => { const h = new Habits(); for (let i = 0; i < 6; i++) h.blow(); expect(h.lesson).toBeNull(); });
  test('arms up against whoever only strikes', () => { const h = new Habits(); for (let i = 0; i < 12; i++) { h.blow(); h.update(0.8); } expect(h.lesson).toBe('arms'); });
  test('round whoever hides behind their arms', () => { const h = new Habits(); for (let i = 0; i < 4; i++) { h.guard(); h.blow(); h.update(1); } expect(h.lesson).toBe('flank'); });
  test('one who does both teaches them nothing, and it is forgotten', () => {
    const h = new Habits();
    for (let i = 0; i < 4; i++) { h.guard(); for (let k = 0; k < 3; k++) h.blow(); }
    expect(h.lesson).toBeNull();
    const g = new Habits();
    for (let i = 0; i < 12; i++) g.blow();
    g.update(60);
    expect(g.lesson).toBeNull();
  });
});
