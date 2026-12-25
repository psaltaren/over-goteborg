import { expect, test } from 'bun:test';
import { working, type Now } from '../src/game/city/hunt/keys';

const NOW: Now = { on: 'foot', held: false, armed: false, phones: false, touch: false };
const words = (now: Partial<Now>) => working({ ...NOW, ...now }).map(([, w]) => w);

test('the list says only what works right now', () => {
  expect(words({})).not.toContain('reload');
  expect(words({})).not.toContain('throwIt');
  expect(words({ armed: true })).toEqual(expect.arrayContaining(['aim', 'reload', 'strike']));
  expect(words({ phones: true })).toContain('throwIt');
  expect(words({ on: 'scooter' })).toEqual(['drive', 'boost', 'off']);
  expect(words({ on: 'car' })).toEqual(['drive', 'off']);
});

test('held, there is one thing to do', () => {
  expect(words({ held: true, armed: true })).toEqual(['tear']);
  expect(words({ held: true, touch: true })).toEqual(['tear']);
});

test('on a phone it stays short', () => {
  for (const on of ['foot', 'scooter', 'car'] as const) expect(words({ on, touch: true, armed: true, phones: true }).length).toBeLessThanOrEqual(3);
});
