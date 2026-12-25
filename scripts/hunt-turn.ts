// What comes of turning round to the one who follows (`?jakt`), with `bun run dev` running: `bun scripts/hunt-turn.ts`.
// The parcel is taken and walked away with; after the warning the player looks back, looks away, looks back again, and
// in a second go walks up to them. Also that the music goes with it. Pictures go to shots/hunt/turn/. `--touch`: a phone.

import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const touch = process.argv.includes('--touch'), OUT = `shots/hunt/turn${touch ? '-touch' : ''}`;
mkdirSync(OUT, { recursive: true });
let bad = 0;
const want = (what: string, ok: boolean, seen: unknown) => { if (!ok) bad++; console.log(`${ok ? 'ok ' : 'BAD'} ${what}: ${JSON.stringify(seen)}`); };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(), errors: string[] = [];
page.on('pageerror', (e) => errors.push(String((e as Error).stack ?? e).slice(0, 400)));
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text().slice(0, 300)); });
await page.setViewport(touch ? { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1280, height: 720 });
await page.goto('http://localhost:5180/?debug&jakt&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 1000));
await page.click('#start');
await page.waitForFunction('window.__us?.hunt?.crowd', { timeout: 40_000 });
// Everything the story does, in order, and ways to walk and look.
await page.evaluate(`(() => {
  const { hunt, player } = __us, h = hunt.happen.bind(hunt);
  window.T = { log: [], said: [], hunt, player };
  hunt.happen = (b) => { T.log.push(b.do === 'message' ? '"' + b.id + '"' : b.do); h(b); };
  const v = hunt.voices.say.bind(hunt.voices); hunt.voices.say = (k, at) => { T.said.push(k); v(k, at); };
  hunt.crowd.most = 0; hunt.crowd.clear(); hunt.traffic.most = hunt.traffic.kerbs = 0;
  T.toward = () => { const w = hunt.mira.walker, f = player.feet; return Math.atan2(-(w.x - f.x), -(w.z - f.z)); };
  T.gap = () => +hunt.mira.distance(player.feet).toFixed(1);
  T.go = (seconds, to) => { let way = []; for (let i = 0; i < seconds * 5; i++) { const f = player.feet; if (!way.length) way = hunt.ground.path(f.x, f.z, to[0], to[1], 2) ?? []; while (way.length > 1 && Math.hypot(way[0][0] - f.x, way[0][1] - f.z) < 0.9) way.shift(); const n = way[0] ?? to; player.yaw = Math.atan2(-(n[0] - f.x), -(n[1] - f.z)); player.setTouchMovement(1, 0); __us.step(0.2, 30); } player.setTouchMovement(0, 0); };
  T.start = () => { T.log.length = T.said.length = 0; const b = hunt.box.position; player.teleport(player.feet.clone().set(b.x, b.y + 0.2, b.z)); __us.step(0.4, 30); T.go(29, [394, -357]); };
})()`);
const run = <V>(code: string) => page.evaluate(`(() => { const { hunt, player } = T; ${code} })()`) as Promise<V>;
const snap = (name: string) => page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 88 });
/** Turned round to them, a third of a turn at most in a step, and then so many seconds. */
const turn = (seconds: number) => run(`for (let i = 0; i < 8; i++) { const d = Math.atan2(Math.sin(T.toward() - player.yaw), Math.cos(T.toward() - player.yaw)); player.yaw += Math.max(-0.5, Math.min(0.5, d)); player.pitch = -0.05; __us.step(0.07, 30); } __us.step(${seconds}, 30);`);

await run('T.start();');
const warned = await run<{ warned: boolean; gap: number; light: number; log: string[] }>('return { warned: hunt.story.warned, gap: T.gap(), light: +hunt.stage.lights.levelAt(hunt.mira.walker.x, hunt.mira.walker.z).toFixed(2), log: T.log };');
want('the warning is given, and they stand behind, near enough to be seen', warned.warned && warned.gap > 7 && warned.gap < 26, warned);
await turn(0.9);
const first = await run<{ log: string[]; held: number; mood: string; hand: number; still: boolean }>('return { log: T.log, held: +hunt.hold2.toFixed(1), mood: hunt.music.mood, hand: +hunt.hand.toFixed(2) };');
want('seen: the street is silent and a hand is up', first.log.includes('turned') && first.held > 0.5 && first.mood === 'hush' && first.hand > 0.8, first);
await snap('1-turned');
await run('__us.step(3.5, 30);');
const told = await run<{ log: string[]; said: string[]; mood: string }>('return { log: T.log, said: T.said, mood: hunt.music.mood };');
want('then it is remarked on, and the street comes back', told.said.includes('turned') && told.mood === 'near', told);
const was = await run<number>('const g = T.gap(); player.yaw += Math.PI; __us.step(1.4, 30); return g;');
const gone = await run<{ log: string[]; gap: number }>('return { log: T.log, gap: T.gap() };');
want('looked away from, they are gone', gone.log.includes('gone'), gone);
await turn(0.4);
const second = await run<{ log: string[]; gap: number }>('return { log: T.log, gap: T.gap() };');
want('and there again, nearer', second.log.includes('nearer') && second.gap < was + 0.5 && !second.log.includes('chase'), { was, ...second });
await snap('2-nearer');
await run('player.yaw += Math.PI; T.go(26, [394, -357]);');
const after = await run<{ log: string[]; mood: string }>('return { log: T.log, mood: hunt.hunter.mood };');
want('and then the hunt is on', after.log.includes('chase'), after);
await snap('3-hunted');

// Once more, and up to them.
await page.evaluate('T.hunt.grip ?? T.hunt.seize(); T.hunt.restart()');
await new Promise((r) => setTimeout(r, 1200));
await run('T.start();');
await turn(4);
await run('for (let i = 0; i < 90 && !T.log.includes("whisper"); i++) { player.yaw = T.toward(); player.setTouchMovement(1, 0); player.setTouchRunning(T.gap() > 8); __us.step(0.1, 30); } player.setTouchMovement(0, 0); player.setTouchRunning(false); __us.step(1, 30);');
want('no grip is left over from before', await run<boolean>('return hunt.grip === null && hunt.body.health === 100;'), null);
const near = await run<{ log: string[]; said: string[]; gap: number }>('return { log: T.log, said: T.said, gap: T.gap() };');
want('walked up to, they whisper', near.log.includes('whisper') && near.said.includes('whisper') && near.gap < 4.5, near);
await snap('4-whisper');
await run('__us.step(3, 30);');
const left = await run<{ gap: number; heard: boolean }>('return { gap: T.gap(), heard: hunt.story.heard };');
want('and are gone into the dark', left.gap > 20 && left.heard, left);
want('no errors', errors.length === 0, errors.slice(0, 3));
await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 4000))]);
process.exit(bad ? 1 : 0);
