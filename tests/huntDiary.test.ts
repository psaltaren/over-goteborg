import { expect, test } from 'bun:test';
import { Diary, player, tell, type Line, type Seen } from '../src/game/city/hunt/diary';

const HERE: Seen = { stretch: 'fetch', x: 0, z: 0, health: 100, dead: null, arrests: 0, caught: 0, tale: null, end: null, kills: 0, busy: false };
/** Plays frames of a quarter second; `each` says what is seen at a time. */
function played(seconds: number, each: (t: number) => Partial<Seen>): Line[] {
  const got: Line[] = []; let t = 0;
  const d = new Diary(() => t, (l) => got.push(...l));
  d.begin({ at: 'now', touch: true, size: '390x844', build: 'x', from: null });
  for (; t < seconds; t += 0.25) d.watch({ ...HERE, x: t * 3, ...each(t) });
  d.away();
  return got;
}

test('a number or a letter says who plays, and nothing that could be a path or a name with spaces', () => {
  expect(player('?jakt&prov=2')).toBe('2');
  expect(player('?jakt&prov=A')).toBe('a');
  for (const q of ['?jakt', '?jakt&prov=', '?jakt&prov=../x', '?jakt&prov=Karin%20A']) expect(player(q)).toBeNull();
});

test('one death is one death, however long it lasts, and is put down to its stretch', () => {
  const told = tell(played(60, (t) => ({ stretch: t < 20 ? 'fetch' : 'brunn', dead: (t > 30 && t < 33) || (t > 50 && t < 52) ? 'bite' : null })));
  expect(told.stretches.map((s) => [s.name, s.deaths])).toEqual([['fetch', []], ['brunn', ['bite', 'bite']]]);
  expect(told.stretches[0].seconds).toBeCloseTo(20, 0);
  expect(told.touch).toBe(true);
});

test('who stops before the end gave up where they were; who came to an end did not', () => {
  expect(tell(played(40, (t) => ({ stretch: t < 20 ? 'brunn' : 'wave 2' }))).quit).toBe('wave 2');
  const done = tell(played(40, (t) => ({ stretch: t < 20 ? 'answer' : 'over', end: t < 21 ? null : 4 })));
  expect(done.quit).toBeNull();
  expect(done.ends).toEqual([4]);
});

test('standing still is noticed; reading the card on the screen, or a pause, is not standing still', () => {
  const still = (busy: boolean) => tell(played(90, (t) => ({ x: t < 20 ? t * 3 : 60, busy: busy && t >= 20 }))).stretches[0].still;
  expect(still(false)).toHaveLength(1);
  expect(still(false)[0].seconds).toBeGreaterThan(60);
  expect(still(true)).toHaveLength(0);
  const lines: Line[] = [{ t: 0, do: 'stretch', to: 'fetch', x: 0, z: 0 }, { t: 0, do: 'here', x: 0, z: 0, health: 100, kills: 0, busy: false }, { t: 600, do: 'here', x: 0, z: 0, health: 100, kills: 0, busy: false }];
  expect(tell(lines).stretches[0]).toMatchObject({ seconds: 0, still: [] });
});

test('arrests and being caught are counted, not what was there from the start', () => {
  const [s] = tell(played(30, (t) => ({ arrests: t < 10 ? 1 : 2, caught: t < 5 ? 0 : t < 15 ? 1 : 2 }))).stretches;
  expect([s.arrests, s.grabbed]).toEqual([1, 2]);
});
