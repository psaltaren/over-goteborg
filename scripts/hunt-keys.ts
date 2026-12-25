// The list of what the keys do (`?jakt`), with `bun run dev` running: `bun scripts/hunt-keys.ts`. On a computer and on a
// phone: it is there or not as it was left, the key and the button both turn it, it follows what one is doing, and it
// covers nothing else. Pictures go to shots/hunt/keys/.

import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', OUT = 'shots/hunt/keys';
mkdirSync(OUT, { recursive: true });
let bad = 0;
const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function look(tag: string, touch: boolean, wide = false): Promise<void> {
  const want = (what: string, ok: boolean, seen: unknown) => { if (!ok) bad++; console.log(`${ok ? 'ok ' : 'BAD'} ${tag}: ${what}: ${JSON.stringify(seen)}`); };
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => { bad++; console.log('!!', String((e as Error).stack ?? e).slice(0, 500)); });
    await page.setViewport(touch ? { width: wide ? 844 : 390, height: wide ? 390 : 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1280, height: 720 });
    const open = async () => {
      await page.goto('http://localhost:5180/?debug&jakt&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
      await rest(1000);
      if (touch) await page.tap('#start'); else await page.click('#start');
      await page.waitForFunction('window.__us?.hunt?.crowd && window.__us.hunt.horde', { timeout: 40_000 });
      await rest(700);
    };
    const list = () => page.evaluate("[...document.querySelectorAll('.hunt-keys:not([hidden]) div')].map((d) => [[...d.querySelectorAll('kbd')].map((k) => k.textContent).join('/'), d.querySelector('dd').textContent])") as Promise<string[][]>;
    const press = async () => { if (touch) await page.tap('.hunt-ask'); else await page.keyboard.press('KeyH'); await rest(250); };
    const run = async (body: string) => { await page.evaluate(`(() => { const { hunt, player } = __us; ${body} })()`); await rest(500); };
    /** What of the picture it lies over. */
    const over = () => page.evaluate(`(() => { const all = [...document.querySelectorAll('.hunt-keys, .hunt-ask, .hunt-mute:not(.hunt-ask), .hunt-side > *, .hunt-gun, .hunt-stars, .hud-status, .hunt-buttons button, .touch-controls button, .touch-controls .touch-stick, .hud-caption.is-on')].filter((e) => !e.hidden && e.getClientRects().length && getComputedStyle(e).opacity !== '0' && e.textContent.trim() !== '');
      const mine = all.filter((e) => e.matches('.hunt-keys, .hunt-ask')), hit = []; for (const a of mine) for (const b of all) { if (a === b) continue; const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) hit.push(a.className + ' / ' + b.className); }
      return hit; })()`) as Promise<string[]>;
    const snap = (n: string) => page.screenshot({ path: `${OUT}/${tag}-${n}.jpg`, type: 'jpeg', quality: 85 });
    await open();
    const first = await list();
    want('there from the start on a computer, asked for on a phone', touch ? first.length === 0 : first.length >= 8, first);
    if (touch) await press();
    want('every row says which button', (await page.evaluate("[...document.querySelectorAll('.hunt-keys kbd')].every((k) => k.offsetWidth > 0)")) === true, null);
    const foot = await list();
    want('says what works on foot, and nothing about what one does not have', foot.length >= 2 && !JSON.stringify(foot).includes('Ladda') && !JSON.stringify(foot).includes('Kasta'), foot);
    await snap('foot');
    want('and lies over nothing', (await over()).length === 0, await over());
    await run("hunt.resume(2, { deed: 'opened', heard: false });");
    await rest(1500);
    await run('hunt.phones = 2; hunt.report("punch");');
    const armed = await list();
    want('the pistol and the phones are there once one has them', JSON.stringify(armed).includes('Sikta') && (touch || (JSON.stringify(armed).includes('Ladda') && JSON.stringify(armed).includes('Kasta'))), armed);
    await snap('armed');
    want('and that lies over nothing', (await over()).length === 0, await over());
    // The longest line there is, in every width of window the game is played in.
    for (const width of touch ? [] : [800, 960, 1100, 1240, 1280, 1440]) {
      await page.setViewport({ width, height: 720 });
      await run("hunt.stage.hud.say('Mira kastar en kofot till dig. Håll in musknappen för ett tungt slag uppifrån, och släpp när den är nära.', 9);");
      const line = await page.evaluate("(() => { const r = document.querySelector('.hud-caption.is-on').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })()");
      want(`a long line beside it in ${width}`, line === true && (await over()).length === 0, await over());
    }
    if (!touch) await page.setViewport({ width: 1280, height: 720 });
    await press();
    want('put away', (await list()).length === 0, await list());
    await open();
    want('and it stays away the next time', (await list()).length === 0, await list());
    if (touch) await page.tap('.hunt-ask'); else await page.click('.hunt-ask');
    await rest(300);
    want('the button brings it back', (await list()).length >= 2, (await list()).length);
  } catch (e) { bad++; console.log('!!', tag, String((e as Error).stack ?? e).slice(0, 500)); } finally { await Promise.race([browser.close(), rest(4000)]); }
}
await Promise.all([look('computer', false), look('phone', true), look('phone-wide', true, true)]);
process.exit(bad ? 1 : 0);
