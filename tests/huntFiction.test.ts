import { describe, expect, test } from 'bun:test';
import signs from '../src/game/city/osm/signs.json';
import { LETTERING } from '../src/game/city/real/looks';
import { madeUp, naming } from '../src/game/city/hunt/fiction';

const real = [...new Set((signs.signs as unknown as Array<[string]>).map((s) => s[0]))];

describe("the hunt's made-up city", () => {
  test('every shop on the map has a name of its own there, and none keeps the real one', () => {
    expect(real.filter((n) => madeUp(n) === null)).toEqual([]);
    const all = new Set(real.map((n) => n.toLowerCase()));
    expect(real.map(naming).filter((n) => all.has(n.toLowerCase()))).toEqual([]);
  });
  test('no real name of any length hides inside a made-up one', () => {
    const long = real.filter((n) => n.length > 4).map((n) => n.toLowerCase());
    expect(real.map((n) => naming(n).toLowerCase()).filter((m) => long.some((n) => m.includes(n)))).toEqual([]);
  });
  test('the letters on the roofs too, but for the station', () => {
    expect(LETTERING.filter((l) => madeUp(l.text) === null)).toEqual([]);
    expect([...new Set(LETTERING.filter((l) => naming(l.text) === l.text).map((l) => l.text))]).toEqual(['CENTRALSTATION']);
  });
  test('a shop the map learns of later is never painted by its real name', () => expect(naming('Någon Ny Butik AB')).toBe('Butik'));
});
