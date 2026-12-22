// Pictures of Brunnsparken and Drottningtorget from fixed places, to compare one look with another: `bun scripts/evening-shots.ts` (with
// `bun run dev` running). They go to `shots/evening/<name>/` (ignored by git) with a contact sheet, `sheet.png`.
//
//   bun scripts/evening-shots.ts --name before              the city as it is, by day and in the evening
//   bun scripts/evening-shots.ts --name after --evening     with `?kvall`, the rainy evening look
//   --views north,canal   --phone   --clock 2026-12-22T17:10   --weather rain   --url http://localhost:5180/

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { PLACES, yawToward, type Pt } from '../src/game/city/geo';

const flag = (name: string) => process.argv.includes(`--${name}`);
const arg = (name: string, fallback: string) => (flag(name) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const [bx, bz] = PLACES.Brunnsparken;

/** Each view: where one stands (meters from Brunnsparken's middle), and what one looks at. */
export const VIEWS: Record<string, { at: Pt; to: Pt }> = {
  tracks: { at: [bx, bz], to: PLACES.Kungsportsplatsen },
  north: { at: [bx + 34, bz + 12], to: [bx + 30, bz - 90] },
  east: { at: [bx, bz], to: PLACES.Drottningtorget },
  west: { at: [bx - 4, bz], to: PLACES.Stenpiren },
  // Drottningtorget, from where the photographs of its houses were taken.
  station: { at: [86, -326], to: [58, -292] },
  kiosk: { at: [106, -368], to: [80, -332] },
  eggers: { at: [100, -366], to: [140, -318] },
  post: { at: [84, -372], to: [20, -360] },
  radisson: { at: [72, -384], to: [138, -434] },
  opera: { at: [112, -372], to: [202, -322] },
  hyatt: { at: [136, -262], to: [112, -212] },
  grandcentral: { at: [-14, 48], to: [40, 2] },
  clarion: { at: [52, -372], to: [12, -352] },
  eggers2: { at: [104, -340], to: [140, -318] },
  cathedral: { at: PLACES.Domkyrkan, to: PLACES.Brunnsparken },
  // On from the station, where the evening starts, to Domkyrkan.
  start: { at: [66, -306], to: PLACES.Brunnsparken },
  nordstan: { at: [322, -392], to: [318, -345] },
  johanna: { at: [410, -404], to: [392, -389] },
  arkaden: { at: [447, -412], to: [390, -440] },
  canal: { at: [470, -356], to: [560, -440] },
  gustaf: { at: [492, -352], to: [474, -285] },
  radhuset: { at: [492, -335], to: [560, -322] },
  tyska: { at: [572, -413], to: [632, -330] },
  museum: { at: [664, -413], to: [708, -345] },
  sodra: { at: [712, -358], to: [672, -428] },
  hamngatan: { at: [752, -400], to: [745, -520] },
  lejon: { at: [457, -404], to: [447, -396] },
  sahlgren: { at: [650, -372], to: [652, -340] },
  svea: { at: [756, -520], to: [782, -440] },
  dom: { at: [716, -566], to: [680, -564] },
  kungsgatan: { at: [757, -580], to: [752, -660] },
};

if (import.meta.main) {
  const out = join('shots', 'evening', arg('name', 'now'));
  mkdirSync(out, { recursive: true });
  const phone = flag('phone');
  const size = phone ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1280, height: 720, deviceScaleFactor: 1 };
  const url = new URL(arg('url', 'http://localhost:5180/'));
  url.searchParams.set('debug', '');
  url.searchParams.set('clock', arg('clock', '2026-12-22T17:10'));
  url.searchParams.set('weather', arg('weather', 'rain'));
  if (flag('evening')) url.searchParams.set('kvall', '');
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage();
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warn') console.log(`[${m.type()}]`, m.text().slice(0, 1500)); });
    page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 600)));
    await page.setViewport(size);
    for (let attempt = 0; ; attempt++) {
      try {
        await page.goto(url.toString(), { waitUntil: 'load' });
        await new Promise((r) => setTimeout(r, 1500));
        await page.click('#start');
        await page.waitForFunction('window.__us', { timeout: 20_000 });
        break;
      } catch (err) {
        if (attempt >= 1) throw err;
      }
    }
    if (!flag('hud')) await page.addStyleTag({ content: 'body * { visibility: hidden !important; } canvas.game-canvas { visibility: visible !important; }' });
    const names = arg('views', Object.keys(VIEWS).join(',')).split(',');
    const start = (await page.evaluate('__us.time')) as number;
    for (const name of names) {
      const { at, to } = VIEWS[name];
      await page.evaluate(`(async () => { const p = __us.player; if (__us.evening?.rider?.scooter) __us.evening.rider.use(); p.teleport(p.feet.clone().set(${at[0]}, 18.3, ${at[1]}), ${yawToward(at, to)}); await __us.world.settle(${at[0]}, ${at[1]}, 30000, 600); __us.time = ${start} + 20; ${arg('eval', '')} })()`);
      await new Promise((r) => setTimeout(r, 1500));
      const info = (await page.evaluate('({ calls: __us.renderer.info.render.calls, triangles: __us.renderer.info.render.triangles })')) as { calls: number; triangles: number };
      await page.screenshot({ path: join(out, `${name}.png`) });
      console.log(name.padEnd(12), info.calls, 'calls', info.triangles, 'triangles');
    }
    const sheet = await browser.newPage();
    const cols = phone ? 5 : 2;
    await sheet.setViewport({ width: phone ? 1500 : 1600, height: 900 });
    await sheet.setContent(`<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(${cols},1fr);gap:4px;font:600 16px system-ui;color:#fff">${names.map((n) => `<div style="position:relative"><img style="width:100%;display:block" src="data:image/png;base64,${readFileSync(join(out, `${n}.png`)).toString('base64')}"><b style="position:absolute;left:8px;top:6px;text-shadow:0 0 4px #000">${n}</b></div>`).join('')}</body>`);
    writeFileSync(join(out, 'sheet.png'), await sheet.screenshot({ fullPage: true }));
  } finally {
    await browser.close();
  }
}
