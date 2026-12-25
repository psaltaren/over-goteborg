// Whether the hunt keeps to its made-up city, with `bun run dev` running: `bun scripts/hunt-fiction.ts`. The page is
// opened as a player has it (no `debug`, the live trams chosen before): no word may be asked of Västtrafik, and the
// trams must run all the same. Then pictures of the streets, by the hunt and by the walk, in shots/hunt/fiction/.

import { mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', OUT = 'shots/hunt/fiction';
mkdirSync(OUT, { recursive: true });
const rest = (ms: number) => new Promise((r) => setTimeout(r, ms)), bad: string[] = [];
const WHEN = 'clock=2026-12-22T17:10&weather=rain';

await Promise.all((['jakt', 'jakt&debug&live', 'debug&live'] as const).map(async (mode) => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage(), asked: string[] = [];
    page.on('request', (r) => { if (/feeds\/(vt|situations)|vasttrafik/.test(r.url())) asked.push(r.url()); });
    page.on('pageerror', (e) => bad.push(`${mode}: ${String(e).slice(0, 300)}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/404|50\d|Failed to load/.test(m.text())) bad.push(`${mode}: ${m.text().slice(0, 300)}`); });
    await page.evaluateOnNewDocument(`localStorage.setItem('under-stockholm:live-trams', 'on')`);
    await page.setViewport({ width: 1280, height: 720 });
    await page.goto(`http://localhost:5180/?${mode}&${WHEN}`, { waitUntil: 'load' });
    await rest(1200);
    await page.click('#start');
    await rest(9000);
    const hunt = mode.startsWith('jakt');
    if (hunt && asked.length) bad.push(`${mode} asked ${asked[0]}`);
    // The walk still does, or this proves nothing.
    if (!hunt && !asked.length) bad.push('the walk asks nothing either: the check is blind');
    console.log(`?${mode}: ${asked.length} questions to the live feeds`);
    if (!mode.includes('debug')) return;
    await page.waitForFunction('window.__us', { timeout: 30_000 });
    const n = (await page.evaluate('(() => { const t = typeof __us.tramStates === "function" ? __us.tramStates() : __us.tramStates; return t?.size ?? t?.length ?? __us.trams.trams?.length ?? 0; })()')) as number;
    if (!(n > 0)) bad.push(`${mode}: no trams`);
    for (const [k, [at, to]] of [['Drottningtorget', 'Brunnsparken'], ['Brunnsparken', 'Kungsportsplatsen'], ['Kungsportsplatsen', 'Domkyrkan'], ['Drottningtorget', 'Centralen']].entries()) {
      await page.evaluate(`__us.go('${at}', '${to}')`);
      await rest(1500);
      writeFileSync(`${OUT}/${hunt ? 'jakt' : 'walk'}-${k}.jpg`, await page.screenshot({ type: 'jpeg', quality: 82 }));
    }
    // A shopfront, and the hunt's police car, from near.
    if (hunt) {
      await page.evaluate(`(() => { const p = __us.player; p.teleport(p.feet.clone().set(590, 18.3, -437), 2.6); p.pitch = 0.12; })()`);
      await rest(1500);
      writeFileSync(`${OUT}/jakt-4.jpg`, await page.screenshot({ type: 'jpeg', quality: 82 }));
      await page.evaluate('__us.hunt.resume(0, { deed: "thrown", heard: true })');
      await rest(1500);
      await page.evaluate(`(() => { const { hunt, player } = __us; hunt.night.act = 'brunn'; player.teleport(player.feet.clone().set(394, 18.3, -357), 0); __us.step(0.2, 30); const c = hunt.patrolCar; player.teleport(player.feet.clone().set(c.x + 4, 18.3, c.z + 4), Math.PI / 4); player.pitch = -0.05; __us.step(0.5, 30); hunt.horde.clear(); })()`);
      await rest(300);
      writeFileSync(`${OUT}/jakt-5.jpg`, await page.screenshot({ type: 'jpeg', quality: 82 }));
      const says = (await page.evaluate('__us.hunt.notice')) as string | null;
      if (!says?.includes('bud')) bad.push(`the stops say ${says}`);
    }
  } catch (e) { bad.push(`${mode}: ${String(e).slice(0, 300)}`); } finally { await Promise.race([browser.close(), rest(5000)]); }
}));
for (const b of bad) console.log('!!', b);
process.exit(bad.length ? 1 : 0);
