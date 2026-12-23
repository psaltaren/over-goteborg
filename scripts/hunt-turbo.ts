// Rides the scooter with its burst in the hunt (`?jakt`), with `bun run dev` running: `bun scripts/hunt-turbo.ts`. Fails
// if the burst does not go faster, does not run out, or the page logs an error. Pictures in shots/hunt/turbo/.

import { mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = 'shots/hunt/turbo';
mkdirSync(OUT, { recursive: true });
const bad: string[] = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function ride(name: string, width: number, height: number, phone: boolean): Promise<void> {
  const page = await (await browser.createBrowserContext()).newPage();
  page.on('pageerror', (e) => bad.push(`${name}: ${String((e as Error).stack ?? e).slice(0, 400)}`));
  await page.setViewport({ width, height, isMobile: phone, hasTouch: phone });
  await page.goto('http://localhost:5180/?debug&jakt&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 1000));
  await page.click('#start');
  await page.waitForFunction('window.__us?.hunt?.crowd', { timeout: 30_000 });
  const got = (await page.evaluate(`(() => {
    const { player, evening } = __us, { rider } = evening, step = (s) => { let top = 0; for (let i = 0; i < s * 30; i++) { __us.step(1 / 30, 30); top = Math.max(top, rider.scooter?.speed ?? 0); } return top; };
    // The scooter nearest the start, pointed down the open square.
    const spot = rider.spots[0];
    player.teleport(player.feet.clone().set(spot.x + 0.6, 18.35, spot.z), 0); step(0.3);
    rider.use(); window.__go = step;
    if (!rider.scooter) return null;
    rider.scooter.heading = player.yaw = ${0.6};
    player.setTouchMovement(1, 0);
    const slow = step(2);
    player.setTouchRunning(true);
    const fast = step(1.6);
    return { slow: slow * 3.6, fast: fast * 3.6, left: rider.turbo.charge, on: rider.scooter !== null };
  })()`)) as { slow: number; fast: number; left: number; on: boolean } | null;
  // The buttons must be on the screen, clear of each other.
  const hidden = (await page.evaluate(`(() => { const all = [...document.querySelectorAll('.is-touch button')].filter((b) => b.offsetParent && !b.closest('.hunt-card, [role=dialog], dialog')).map((b) => [b.textContent.trim(), b.getBoundingClientRect()]).filter(([, r]) => r.width);
    return all.flatMap(([n, r], i) => [...(r.top < 0 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight ? [n + ' off the screen'] : []), ...all.slice(i + 1).filter(([, q]) => r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom).map(([m]) => n + ' over ' + m)]); })()`)) as string[];
  if (phone && hidden.length) bad.push(`${name}: ${hidden.join(', ')}`);
  writeFileSync(`${OUT}/${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 80 }));
  const spent = (await page.evaluate('(() => { let low = 1; for (let i = 0; i < 4; i++) { __go(1); low = Math.min(low, __us.evening.rider.turbo.charge); } return low; })()')) as number;
  const ok = !!got && got.slow < 20.1 && got.fast > 30 && got.left < 0.7 && spent < 0.3;
  console.log(ok ? 'ok ' : 'BAD', name, JSON.stringify({ ...got, spent }));
  if (!ok) bad.push(name);
}
try { await Promise.all([ride('desktop', 1280, 720, false), ride('phone', 390, 844, true), ride('phone-wide', 844, 390, true)]); } catch (err) { bad.push(String(err).slice(0, 400)); } finally { await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]); }
for (const b of bad) console.log('FAIL', b);
process.exit(bad.length ? 1 : 0);
