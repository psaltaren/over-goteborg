// Plays the night of the hunt through by itself (`?jakt`, from the label to the last call), with `bun run dev` running:
// `bun scripts/hunt-night.ts`. Someone who walks to the goal, strikes whoever comes near, shoots who does not and tears
// loose when held. Fails if a goal is never come to, if nobody can be killed, if anyone comes through a wall in the
// hall, if either ending is missing, or if the page logs an error.
//
//   --tale left|opened|thrown[+heard]   what was done with the parcel (thrown+heard: Mira is there all the way)
//   --plain   only the plain kind of them, to compare with
//   --touch   as on a phone, with as many of them as there
//   --style poor|runs   someone who is late and aims badly, or who runs past them
//   --who     who is about in the hall, every three seconds
//   --shots   pictures on the way, in shots/hunt/night/    --from 0|1|2   from Domkyrkan, Brunnsparken, the station

import { mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { BOT } from './hunt-bot';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TOUCH = process.argv.includes('--touch'), SHOTS = process.argv.includes('--shots'), OUT = 'shots/hunt/night';
const from = process.argv.includes('--from') ? Number(process.argv[process.argv.indexOf('--from') + 1]) : 0;
const tale = process.argv.includes('--tale') ? process.argv[process.argv.indexOf('--tale') + 1] : 'thrown+heard', TALE = { deed: tale.split('+')[0], heard: tale.endsWith('+heard') };
if (SHOTS) mkdirSync(OUT, { recursive: true });

const bad: string[] = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const began = Date.now();
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => bad.push(String((e as Error).stack ?? e).slice(0, 500)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) bad.push(m.text().slice(0, 400)); });
  await page.setViewport(TOUCH ? { width: 390, height: 695, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : SHOTS ? { width: 1280, height: 720 } : { width: 480, height: 270 });
  await page.goto('http://localhost:5180/?debug&jakt&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 1000));
  await page.click('#start');
  await page.waitForFunction('window.__us?.hunt?.horde && window.__us.hunt.crowd', { timeout: 40_000 });
  await page.evaluate(`__us.hunt.resume(${from}, ${JSON.stringify(TALE)})`);
  await new Promise((r) => setTimeout(r, 1500));
  await page.evaluate(`window.__style = ${JSON.stringify(process.argv.includes('--style') ? process.argv[process.argv.indexOf('--style') + 1] : 'good')}`);
  await page.evaluate(BOT);
  await page.evaluate(`(() => { const { hunt } = __us, h = hunt.horde, b = __bot, was = h.strike.bind(h), start = hunt.arms.start.bind(hunt.arms); b.blows = {}; const at = (k) => (b.blows[k] ??= [0, 0, 0]);
    hunt.arms.start = (...a) => { const did = start(...a); if (did) at(hunt.arms.blow)[0]++; return did; };
    h.strike = (...a) => { const r = was(...a), k = a[6] === 'shot' ? 'shot' : hunt.arms.swinging ?? 'mira'; at(k)[1]++; if (r.dead) at(k)[2]++; return r; }; })()`);
  await page.evaluate(`(() => { const { hunt, player } = __us, was = hunt.crime.bind(hunt), b = __bot; b.crimes = []; hunt.crime = (what, to) => { b.crimes.push([what, hunt.night?.act, Math.round(b.t), to ? +to.distance(player.feet).toFixed(1) : null, hunt.arms.swinging ?? hunt.arms.blow ?? null]); return was(what, to); }; })()`);
  if (process.argv.includes('--plain')) await page.evaluate("Object.defineProperty(__us.hunt.horde, 'mix', { get: () => ({}), set() {} })");
  type State = { rings: boolean; killed: number; up: number; ammo: number; deaths: number; hp: number; act: string; wave: number; asking: boolean; off: number; at: number[]; under: boolean };
  let s: State | null = null, k = 0, last = '', same = 0, arrests = 0, died = false;
  const snap = async (name: string) => { if (SHOTS) writeFileSync(`${OUT}/${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 80 })); };
  for (let i = 0; i < (process.argv.includes('poor') ? 800 : 360) + arrests * 90; i++) {
    s = (await page.evaluate('__play(3)')) as State;
    if (process.argv.includes('--who') && s.wave) console.log(JSON.stringify(await page.evaluate('({ hp: Math.round(__us.hunt.body.health), breath: +__us.hunt.breath.toFixed(2), hands: [...__us.hunt.hands].map((d) => d.kind), hold: +__us.hunt.holds.hold.toFixed(2), held: __bot.held, mira: [__us.hunt.about, __us.hunt.ally, __us.hunt.mira.helpless, +__us.hunt.mira.walker.x.toFixed(1), +__us.hunt.mira.walker.z.toFixed(1), +__us.hunt.mira.y.toFixed(1)].join(), down: !!__us.hunt.body.down, lesson: __us.hunt.horde.lesson, up: __us.hunt.horde.up.map((d) => d.kind[0] + (d.crawling ? "c" : "") + d.distance(__us.player.feet).toFixed(1) + (d.walker.speed < 0.05 ? "!" : "")).join(" ") })')));
    if (i % 3 === 0) await snap(`${String(k++).padStart(3, '0')}-${s.act}${s.wave || ''}`);
    if (i % 12 === 0) console.log(Math.round((Date.now() - began) / 1000), JSON.stringify(s));
    if (s.rings) break;
    if (s.asking) {
      const card = (await page.evaluate("document.querySelector('.hunt-card')?.innerText ?? ''")) as string;
      // Taken all the same: from the pistol again, as a player would. More than twice in one night is too hard.
      if (/^TAGEN/.test(card) && ++arrests <= 2) {
        console.log(`taken: ${JSON.stringify(s)}`);
        await page.evaluate("document.querySelector('.hunt-card button').click()");
        await page.waitForFunction('!__us.hunt.taking && !__us.hunt.waking && !__us.hunt.panel.asking && __us.player.enabled', { timeout: 15_000 });
        const again = (await page.evaluate('({ act: __us.hunt.night?.act, gun: __us.hunt.arms.gun.owned, stars: __us.hunt.wanted.stars })')) as { act: string; gun: boolean; stars: number };
        if (again.act !== 'brunn' || again.gun || again.stars) bad.push(`not let go to fetch it again: ${JSON.stringify(again)}`);
        continue;
      }
      bad.push(`asked too soon: ${JSON.stringify(s)} ${card.replace(/\n+/g, ' | ')}`);
      break;
    }
    // Pulled down once in the second wave: up again in the hall, with the wave from its beginning.
    if (s.act === 'wave' && s.wave === 2 && !died) {
      died = true;
      await page.evaluate(`__us.hunt.strike({ x: 2, y: 1, z: 0, damage: 100, low: false }); __us.step(7, 30)`);
      await new Promise((r) => setTimeout(r, 1400));
      const up = (await page.evaluate('({ deaths: __us.hunt.night.deaths, inside: __us.hunt.inside, left: __us.hunt.night.left, hp: __us.hunt.body.health, on: __us.player.enabled })')) as { deaths: number; inside: boolean; left: number; hp: number; on: boolean };
      if (up.deaths !== 1 || !up.inside || up.left !== (TALE.deed === 'thrown' ? (TOUCH ? 4 : 7) : TOUCH ? 3 : 5) || up.hp < 90 || !up.on) bad.push(`not up again: ${JSON.stringify(up)}`);
    }
    // Whoever fights on one spot, or is up again on it, does not stand still: nothing at all may have come of it.
    const now = `${s.act}${s.wave}${s.at} ${s.hp} ${s.killed} ${s.up} ${s.ammo} ${s.deaths}`;
    same = now === last ? same + 1 : 0;
    last = now;
    if (same > 25) {
      const who = await page.evaluate(`(() => { const { hunt, player } = __us, f = player.feet; return { me: [f.x, f.y, f.z, player.enabled, hunt.panel.asking, !!hunt.cuffs, hunt.hands.size, hunt.arms.busy, !!hunt.driving, hunt.body.rising, hunt.status, hunt.floor.open(f.x, f.z), __bot.goal, __bot.way.length, __bot.stuck, hunt.arms.gun.owned, __us.player.pace], mira: [hunt.mira.walker.x, hunt.mira.walker.z, hunt.mira.helpless], waking: !!hunt.waking, down: !!hunt.body.down, up: hunt.horde.up.map((d) => { const w = d.walker, o = {}; for (const [k, v] of Object.entries(d)) if (['number', 'boolean', 'string'].includes(typeof v)) o[k] = typeof v === 'number' ? +v.toFixed(2) : v; return { ...o, x: +w.x.toFixed(2), z: +w.z.toFixed(2), speed: w.speed, way: w.way?.length, far: +d.distance(f).toFixed(2), doll: !!d.doll, open: hunt.floor.open(w.x, w.z), path: hunt.floor.path(w.x, w.z, f.x, f.z, 2)?.length ?? null }; }) }; })()`);
      bad.push(`stands still: ${JSON.stringify(s)} ${JSON.stringify(who)}`);
      break;
    }
    // The dark between two places runs on the wall's clock.
    await new Promise((r) => setTimeout(r, s!.hp <= 0 || s!.act === 'station' && Math.abs(s!.at[0] - 16) < 6 && Math.abs(s!.at[2] + 4) < 8 ? 300 : 20));
  }
  console.log(((await page.evaluate('__bot.log.join("  ")')) as string), JSON.stringify(s), JSON.stringify(await page.evaluate('({ least: __bot.least, held: __bot.held, most: __bot.most, off: __bot.off, cuffed: __bot.cuffed ?? 0, tossed: __bot.tossed ?? 0, freed: __bot.freed ?? 0, falls: __bot.falls, pains: __bot.pains, crimes: __bot.crimes, blows: __bot.blows })')));
  if (!s?.rings) bad.push('never came to the last call');
  else {
    await snap('998-call');
    const click = async (n: number) => { await page.evaluate(`document.querySelectorAll('.hunt-card button')[${n}].click()`); await new Promise((r) => setTimeout(r, 250)); };
    // Out through the station's door while it rings.
    await page.evaluate('hunt = __us.hunt; hunt.panel.pocket(); __us.world.under = false; __us.player.teleport(__us.player.feet.clone().set(8, 18.2, -4), 1.57); __us.step(9, 30)');
    await new Promise((r) => setTimeout(r, 400));
    const end = (await page.evaluate('({ finale: __us.hunt.finale, asking: __us.hunt.panel.asking })')) as { finale: number; asking: boolean };
    await snap('999-end');
    if (end.finale !== (TALE.deed === 'thrown' || TALE.heard ? 5 : TALE.deed === 'opened' ? 4 : 3) || !end.asking) bad.push(`ended wrong ${JSON.stringify(end)}`);
    // On for its own sake: the first round comes.
    await click(1);
    const free = (await page.evaluate('__play(12), { act: __us.hunt.night.act, wave: __us.hunt.night.wave, up: __us.hunt.horde.up.length }')) as { act: string; wave: number; up: number };
    // The first round on a phone is three of them: it may be over already.
    if (!free.wave || (free.act === 'free' && !free.up)) bad.push(`no free play ${JSON.stringify(free)}`);
  }
  // Whoever fights every one of them on the way still gets there: they are not made up for as fast as they fall.
  const marks = (await page.evaluate('__bot.log')) as string[], dead = (act: string) => Number([...marks].reverse().find((l) => l.startsWith(act))?.match(/dead(\d+)/)?.[1] ?? NaN);
  for (const [a, z] of [['brunn', 'station'], ['station', 'wave1']]) if (dead(z) - dead(a) > 32) bad.push(`${dead(z) - dead(a)} killed from ${a} to ${z}: there is no end to them`);
  if ((s?.off ?? 0) > 0) bad.push(`${s!.off} steps outside the floor`);
} finally {
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]);
}
for (const b of new Set(bad)) console.log('!!', b);
process.exit(bad.length ? 1 : 0);
