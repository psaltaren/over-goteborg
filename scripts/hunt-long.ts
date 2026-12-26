// A long evening of the hunt (`?jakt`), with `bun run dev` running: `bun scripts/hunt-long.ts`, `--touch` as on a phone.
// The night is gone on with from its three places over and over, played, left for the day and begun again. Fails if what
// is on the graphics card, in the physics, in the scene, in the page or in memory keeps growing, or if the game's own
// frames come slower at the end than at the start.
//
//   --rounds 9   how many times round after two to warm up (one is three places, a minute and a half at each)

import puppeteer from 'puppeteer-core';
import { BOT } from './hunt-bot';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TOUCH = process.argv.includes('--touch'), at = process.argv.indexOf('--rounds'), ROUNDS = at > 0 ? Number(process.argv[at + 1]) : 9, WARM = 2;
type Sample = Record<'geometries' | 'textures' | 'bodies' | 'colliders' | 'objects' | 'heapMB' | 'nodes' | 'listeners', number>;
/**
 * How much more there may be in the middle one of the last third of the rounds than of the third before. The middle
 * one, since a round may end with the station still loaded, or with little loaded at all; the last two thirds, since what is kept for later (boxes for
 * trams, squares of the city) fills up over the first rounds and then stays.
 */
const MARGIN: Sample = { geometries: 11, textures: 8, bodies: 30, colliders: 200, objects: 200, heapMB: 4, nodes: 40, listeners: 10 };
const bad: string[] = [];
const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage(), cdp = await page.createCDPSession();
  page.on('pageerror', (e) => bad.push(String((e as Error).stack ?? e).slice(0, 900)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) bad.push(m.text().slice(0, 300)); });
  await page.setViewport(TOUCH ? { width: 390, height: 695, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1280, height: 720 });
  await page.goto('http://localhost:5180/?debug&jakt&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
  await rest(1000);
  await page.click('#start');
  await page.waitForFunction('window.__us?.hunt?.horde && window.__us.hunt.crowd', { timeout: 40_000 });
  await page.evaluate(BOT);

  const sample = async (): Promise<Sample> => {
    for (let i = 0; i < 3; i++) { await cdp.send('HeapProfiler.collectGarbage'); await rest(150); }
    const heap = (await cdp.send('Runtime.getHeapUsage')) as { usedSize: number }, dom = (await cdp.send('Memory.getDOMCounters')) as { nodes: number; jsEventListeners: number };
    const s = (await page.evaluate(`(() => { const { renderer, physics, world } = __us, m = renderer.info.memory; let objects = 0; world.group.parent.traverse(() => objects++); return { geometries: m.geometries, textures: m.textures, bodies: physics.world.bodies.len(), colliders: physics.world.colliders.len(), objects }; })()`)) as Sample;
    return { ...s, heapMB: Math.round(heap.usedSize / 1e5) / 10, nodes: dom.nodes, listeners: dom.jsEventListeners };
  };
  /** The same place each time, with a full lot of them about: the game's own frames, by the wall's clock. */
  const pace = async () => {
    await page.evaluate(`__us.hunt.resume(1, { deed: 'thrown', heard: true })`);
    await rest(3000);
    return (await page.evaluate(`(async () => { const { hunt, player } = __us, h = hunt.horde, f = player.feet; hunt.night.act = 'brunn';
      for (let i = 0; h.up.length < h.most && i < 600; i++) { const p = hunt.ground.somewhere(f.x, f.z, 4, 16, Math.random); if (p) h.add(p).attack = () => null; }
      const took = [], was = hunt.update; let last = performance.now(); hunt.update = function (...a) { const t = performance.now(); took.push(t - last); last = t; return was.apply(this, a); };
      const from = performance.now(); await new Promise((r) => setTimeout(r, 6000)); hunt.update = was; const n = took.length; took.sort((a, b) => a - b);
      return { fps: Math.round(n / ((performance.now() - from) / 1000)), p95: Math.round(took[Math.floor(n * 0.95)] * 10) / 10 }; })()`)) as { fps: number; p95: number };
  };
  /** One time round: every place, half of them left by falling, and then the evening from its beginning. */
  const round = async (k: number) => {
    for (let place = 0; place < 3; place++) {
      await page.evaluate(`__us.hunt.resume(${place}, ${JSON.stringify([{ deed: 'thrown', heard: true }, { deed: 'opened', heard: false }, { deed: 'left', heard: false }][(k + place) % 3])})`);
      await rest(1500);
      for (let i = 0; i < 30; i++) { await page.evaluate('__play(3)'); if (await page.evaluate('__us.hunt.panel.asking || __us.hunt.night?.act === "answer"')) break; await rest(5); }
      // Whatever is asked, by the police or by the end, is answered with the first there is.
      for (let i = 0; i < 4 && (await page.evaluate('__us.hunt.panel.asking')); i++) { await page.evaluate("document.querySelector('.hunt-card button')?.click()"); await rest(1200); }
    }
    await page.evaluate('__us.hunt.restart(); for (let i = 0; i < 20; i++) __us.step(1, 30)');
    await rest(1500);
  };

  const quick = await pace();
  for (let k = 0; k < WARM; k++) await round(k);
  const all = [await sample()];
  console.log('warm', JSON.stringify(all[0]), JSON.stringify(quick));
  for (let k = 0; k < ROUNDS; k++) { await round(WARM + k); all.push(await sample()); console.log(k + 1, JSON.stringify(all.at(-1))); }
  const slow = await pace(), third = Math.max(1, Math.floor(ROUNDS / 3)), middle = (key: keyof Sample, list: Sample[]) => list.map((q) => q[key]).sort((a, b) => a - b)[list.length >> 1];
  console.log('end', JSON.stringify(slow));
  for (const key of Object.keys(MARGIN) as Array<keyof Sample>) { const was = middle(key, all.slice(-2 * third, -third)), is = middle(key, all.slice(-third)); if (is - was > MARGIN[key]) bad.push(`${key} grows: ${was} and then ${is}, ${third} rounds later`); }
  if (!quick.fps || slow.fps < quick.fps - 3) bad.push(`slower at the end: ${JSON.stringify(quick)} and then ${JSON.stringify(slow)}`);
} catch (err) { bad.push(String((err as Error).stack ?? err).slice(0, 900)); } finally { await Promise.race([browser.close(), rest(5000)]); }
for (const b of new Set(bad)) console.log('!!', b);
process.exit(bad.length ? 1 : 0);
