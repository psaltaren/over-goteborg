// Walks to the new Centralstation and through it with the game's own keys, with `bun run dev` running:
// `bun scripts/station-walk.ts`. From where the hunt begins, over the streets to the east doors, through the hall, down
// the escalators to a platform, up again and out to the north; in again and out to the south; and both wells. Fails if a
// leg does not come to its end, if anyone is walked through, or if the page logs an error. About half a minute.
//
//   --shots   pictures on the way, in shots/station/

import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SHOTS = process.argv.includes('--shots');
if (SHOTS) mkdirSync('shots/station', { recursive: true });

/** In the page: along the points one after another; how it went. */
const WALK = `window.__walk = async (way, until, most) => {
  const { player, world, hall } = __us, f = player.feet; let t = 0, least = 9, near = '', stuck = 0, last = null;
  for (const [x, z] of way) {
    for (let k = 0; Math.hypot(x - f.x, z - f.z) > 0.6; k++) {
      if (until === 'under' && world.under || until === 'street' && !world.under) { player.setTouchMovement(0, 0); return { ok: true, t, least, near, at: [f.x, f.y, f.z] }; }
      if (t > most) { player.setTouchMovement(0, 0); return { ok: false, t, least, near, at: [f.x, f.y, f.z], to: [x, z] }; }
      player.yaw = Math.atan2(-(x - f.x), -(z - f.z)) + (stuck > 5 ? 0.9 : 0);
      if (!player.enabled) { await new Promise((r) => setTimeout(r, 50)); }
      // Through a door it goes dark for a moment on the wall's clock.
      if (until && way.length && Math.hypot(way[way.length - 1][0] - f.x, way[way.length - 1][1] - f.z) < 2) await new Promise((r) => setTimeout(r, 40));
      player.setTouchMovement(1, 0); __us.step(0.2, 30); t += 0.2;
      stuck = last && Math.hypot(f.x - last[0], f.z - last[1]) < 0.1 ? stuck + 1 : Math.max(0, stuck - 1); last = [f.x, f.z];
      if (world.under && hall && f.y > 17.5) for (const p of hall.standing) { const d = Math.hypot(p.x - f.x, p.z - f.z); if (d < least) { least = d; near = [f.x, f.y, f.z, p.x, p.z].map((n) => n.toFixed(2)).join(' '); } }
    }
  }
  player.setTouchMovement(0, 0);
  // Pushing on against the door itself.
  if (until) { for (let k = 0; k < 40 && (until === 'under') !== world.under; k++) { player.setTouchMovement(1, 0); __us.step(0.1, 30); await new Promise((r) => setTimeout(r, 30)); } player.setTouchMovement(0, 0); }
  return { ok: !until || (until === 'under') === world.under, t, least, near, at: [f.x, f.y, f.z] };
};`;

type Leg = { ok: boolean; t: number; least: number; near: string; at: number[]; to?: number[] };
const bad: string[] = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => bad.push(String((e as Error).stack ?? e).slice(0, 500)));
  await page.setViewport({ width: 1100, height: 620 });
  await page.goto('http://localhost:5180/?debug&jakt&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 1000));
  await page.click('#start');
  await page.waitForFunction('window.__us && __us.hunt.ground', { timeout: 20_000 });
  await page.evaluate(WALK);
  let n = 0;
  const leg = async (name: string, way: string, until: 'under' | 'street' | null, most: number, y?: [number, number]) => {
    const r = (await page.evaluate(`(async () => __walk(${way}, ${JSON.stringify(until)}, ${most}))()`)) as Leg;
    // The dark between two sides of a door runs on the clock on the wall.
    if (until) await new Promise((q) => setTimeout(q, 1400));
    await page.evaluate('__us.step(0.4, 30)');
    const ok = r.ok && (!y || (r.at[1] > y[0] && r.at[1] < y[1])) && r.least > 0.5;
    console.log(`${ok ? 'ok ' : 'BAD'} ${name}: ${r.t.toFixed(0)} s, at ${r.at.map((k) => k.toFixed(1)).join(' ')}${r.to ? `, on the way to ${r.to}` : ''}, nearest anyone ${r.least.toFixed(2)}${r.least < 0.6 ? ` (${r.near})` : ''}`);
    if (SHOTS) await page.screenshot({ path: `shots/station/${String(n++).padStart(2, '0')}.png` });
    // What comes after starts from where this one should have ended.
    if (!ok) throw new Error(name);
  };
  // The hunter is let be: this is about the way.
  await page.evaluate("Object.defineProperty(__us.hunt, 'about', { get: () => false, configurable: true })").catch(() => {});
  await leg('over the streets to the east doors', '[...(__us.hunt.ground.path(66, -306, 14.4, -4, 2) ?? []), [14.4, -4], [17, -4]]', 'under', 400);
  const south = -13.6, north = 10.4;
  await leg('through the hall', '[[30, -2.4], [59, -2.4], [66, -2.4], [82, -6.5], [95.2, -7.6]]', null, 90, [17.5, 18.8]);
  await leg('down to the south platform', `[[95.2, ${south}], [84.5, ${south}], [73, ${south}], [56, ${south}]]`, null, 60, [5.5, 7.5]);
  await leg('up again', `[[60, ${south}], [73, ${south}], [82, ${south}], [95.2, ${south}]]`, null, 60, [17.5, 18.8]);
  await leg('out to the north', '[[95.2, -7], [82, -2], [66, -1], [52, 1], [52, 13.6]]', 'street', 90);
  await leg('in from the north', '[[52.2, 19.4]]', 'under', 30);
  await leg('down to the north platform', `[[52, 4], [58, 1.5], [66, 0], [82, 3], [95.2, 4.4], [95.2, ${north}], [84.5, ${north}], [73, ${north}], [56, ${north}]]`, null, 90, [5.5, 7.5]);
  await leg('up from the north platform', `[[60, ${north}], [73, ${north}], [82, ${north}], [95.2, ${north}]]`, null, 60, [17.5, 18.8]);
  await leg('out to the south', '[[95.2, 4], [82, 0], [66, -2], [55, -8], [52, -18.6]]', 'street', 90);
  await leg('back to the square', '__us.hunt.ground.path(51.6, -30.4, 66, -300, 2) ?? [[0, 0]]', null, 400, [17.5, 18.8]);
} catch (err) {
  bad.push(String(err).slice(0, 400));
} finally {
  // Under Bun the closing can wait for ever.
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]);
}
for (const b of bad) console.log('FAIL', b);
if (bad.length) process.exit(1);
console.log('The station can be walked, from the street to the trains.');
process.exit(0);
