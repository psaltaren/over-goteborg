// What is written down when someone tries the hunt out (`?jakt&prov=…`), with `bun run dev` running: `bun
// scripts/hunt-diary.ts`. Dies once, chooses, comes to the hall and closes the page; then the file is read back. Also
// that the player's own place in the story is let be, and that the dev server takes nothing it should not. Its own
// lines in `playtest/` are removed afterwards.

import { existsSync, readFileSync, rmSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { tell, type Line } from '../src/game/city/hunt/diary.ts';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const WHO = 'selftest', FILE = `playtest/${WHO}.jsonl`;
// As a phone on the home network would have it: a page that is not `localhost`, without opening the server to anyone.
const HOST = '192.168.7.7:5180';
let bad = 0;
const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
const want = (what: string, ok: boolean, seen: unknown) => { if (!ok) bad++; console.log(`${ok ? 'ok ' : 'BAD'} ${what}: ${JSON.stringify(seen)}`); };
rmSync(FILE, { force: true });
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--host-resolver-rules=MAP 192.168.7.7 [::1]'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { bad++; console.log('!!', String((e as Error).stack ?? e).slice(0, 500)); });
  await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
  await page.goto(`http://${HOST}/?debug&jakt&prov=${WHO}&clock=2026-12-22T17:10&weather=rain`, { waitUntil: 'load' });
  await page.evaluate("localStorage.setItem('over-goteborg:jakt-etapp', '1m')");
  await rest(1000);
  await page.tap('#start');
  await page.waitForFunction('window.__us?.hunt?.crowd && window.__us.hunt.horde', { timeout: 40_000 });
  await rest(6000);
  await page.evaluate("(() => { const { hunt } = __us; hunt.body.hurt(200, 'car'); hunt.strike({ x: 1, y: 1, z: 0, damage: 100, low: true }, 'car'); })()");
  await rest(6000);
  await page.evaluate("__us.hunt.resume(2, { deed: 'opened', heard: false })");
  await rest(3000);
  await page.evaluate("__us.hunt.save()");
  const own = await page.evaluate("[localStorage.getItem('over-goteborg:jakt-etapp'), localStorage.getItem('over-goteborg:jakt-prov-selftest-etapp')]") as string[];
  want("the player's own place is let be", own[0] === '1m' && own[1] === '1o', own);
  await page.goto('about:blank');
  await rest(800);
  const lines = readFileSync(FILE, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Line), told = tell(lines);
  want('one death by a car, on the first stretch', told.stretches[0]?.name === 'fetch' && told.stretches[0].deaths.join() === 'car', told.stretches);
  want('the choice, and where they stopped', told.choices.join() === 'opened' && told.quit === 'station' && told.touch, { choices: told.choices, quit: told.quit });
  want('the last line came through as the page closed', lines.at(-1)?.do === 'away', lines.at(-1));
  const send = (who: string, type: string, method = 'POST') => fetch(`http://localhost:5180/prov?who=${encodeURIComponent(who)}`, { method, headers: { 'content-type': type }, ...(method === 'POST' ? { body: '{}' } : {}) }).then((r) => r.status);
  const no = await Promise.all([send('../x', 'application/json'), send(WHO, 'text/plain'), send(WHO, 'application/json', 'GET')]);
  want('nothing else is taken', no.every((s) => s === 400) && !existsSync('x.jsonl'), no);
} catch (e) { bad++; console.log('!!', String((e as Error).stack ?? e).slice(0, 500)); } finally { await Promise.race([browser.close(), rest(4000)]); }
if (!process.argv.includes('--keep')) rmSync(FILE, { force: true });
process.exit(bad ? 1 : 0);
