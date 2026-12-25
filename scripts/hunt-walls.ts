// Where the houses do not quite meet (`?jakt&labb`), with `bun run dev` running: `bun scripts/hunt-walls.ts`. There is
// a gap or two one can squeeze into, and behind them yards with nothing in them where nobody can follow. Fails if the
// player gets farther from the streets than those who hunt can come, or is stopped where there is a street.

import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const bad: string[] = [];
const want = (name: string, ok: boolean, got: unknown) => { console.log(`${ok ? 'ok ' : 'BAD'} ${name}: ${JSON.stringify(got)}`); if (!ok) bad.push(name); };
/** From where, and which way: into the gaps, and along a street. */
const GAPS: Array<[string, number, number, number, number]> = [['up the alley by Domkyrkan', 623.9, -478.3, 623.9, -440], ['by Domkyrkan', 632.5, -478.55, 600, -478.55], ['at Brunnsparken', 313.25, -358, 313.25, -320], ['from the north', 324.25, -127, 324.25, -160]];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => bad.push(String((e as Error).stack ?? e).slice(0, 500)));
  await page.setViewport({ width: 480, height: 270 });
  await page.goto('http://localhost:5180/?debug&jakt&labb&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 1000));
  await page.click('#start');
  await page.waitForFunction('window.__us?.hunt?.horde && window.__us.hunt.crowd', { timeout: 40_000 });
  /** Runs from one place toward another, trying a little to each side as anyone would; how far from open ground at the most, and how far it got. */
  const run = async (x: number, z: number, tx: number, tz: number) => {
    await page.evaluate(`(async () => { const { player, hunt, world } = __us; hunt.crowd.most = 0; hunt.crowd.clear(); await world.settle(${x}, ${z}, 20000, 120); player.teleport(player.feet.clone().set(${x}, 18.1, ${z}), 0); __us.step(0.5, 30); })()`);
    return (await page.evaluate(`(() => { const { player, hunt } = __us, f = player.feet, g = hunt.ground, from = [f.x, f.z]; let off = 0, got = 0;
      const lost = () => { for (let r = 0; r < 60; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.max(Math.abs(a), Math.abs(b)) === r && g.open(f.x + a, f.z + b)) return r; return 60; };
      for (const side of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) { player.teleport(f.clone().set(${x} + ${tx === x ? 1 : 0} * side, 18.1, ${z} + ${tz === z ? 1 : 0} * side), 0); player.setTouchRunning(true);
        for (let i = 0; i < 60; i++) { hunt.traffic.cars.length && hunt.traffic.cars.forEach((c) => hunt.traffic.leave?.(c)); player.yaw = Math.atan2(-(${tx} - f.x), -(${tz} - f.z)); player.setTouchMovement(1, i % 20 > 14 ? 0.6 : 0); __us.step(0.1, 60); off = Math.max(off, lost()); got = Math.max(got, Math.hypot(f.x - from[0], f.z - from[1])); if (hunt.body.down) break; } }
      player.setTouchMovement(0, 0); return { off, got: Math.round(got) }; })()`)) as { off: number; got: number };
  };
  for (const [name, x, z, tx, tz] of GAPS) { const r = await run(x, z, tx, tz); want(`${name}: no farther in than one can be reached`, r.off <= 2, r); }
  const street = await run(560, -483, 520, -483);
  want('a street is a street', street.got > 25, street);
} catch (err) { bad.push(String((err as Error).stack ?? err).slice(0, 900)); } finally { await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]); }
for (const b of bad) console.log('!!', b);
process.exit(bad.length ? 1 : 0);
