// Plays the hunt (`?jakt`) through by itself, with `bun run dev` running: `bun scripts/hunt-play.ts`. Someone who finds
// the way walks and runs from Centralstationen to Domkyrkan with the game's own keys, is hunted, hides or is caught, and
// makes each of the three choices; one more is killed until the story gives up on them. Fails if any of them does not
// come to its end, if the page logs an error, or if anyone is held fast.
//
//   --shots   pictures on the way, in shots/hunt/     --only 0|1|2|lose

import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SHOTS = process.argv.includes('--shots');
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
if (SHOTS) mkdirSync('shots/hunt', { recursive: true });

/** In the page: a few seconds of play, toward where the story points, running when hunted. */
const BOT = `window.__bot = { way: [], goal: null, stuck: 0, was: null, log: [], lastBeat: '' };
window.__play = (seconds) => {
  const { hunt, player } = __us, b = __bot;
  for (let i = 0; i < seconds * 5; i++) {
    const t = hunt.target, f = player.feet;
    // Walked onto a tram through its open doors: off again where it stands.
    const tram = __us.aboard();
    if (tram) {
      player.setTouchMovement(0, 0); __us.step(0.2, 30);
      const st = __us.tramStates().find((x) => x.id === tram.id);
      if (!st || Math.abs(st.speed) < 0.1) { const c = hunt.ground.nearest(f.x, f.z, 9, 1); if (c >= 0) { const [x, z] = hunt.ground.at(c); player.teleport(f.clone().set(x, 18.3, z)); b.log.push('(tram)'); } }
      b.was = null; continue;
    }
    // Held by the arm: every other time torn loose, every other time not.
    if (hunt.grip) { player.setTouchMovement(0, 0); if ((b.tries = (b.tries ?? 0) + 1) % 40 < 20) hunt.punch(); __us.step(0.2, 30); b.was = null; continue; }
    if (!t || hunt.panel.asking || !player.enabled || hunt.body.down) { player.setTouchMovement(0, 0); __us.step(0.2, 30); b.was = null; if (hunt.panel.asking) break; continue; }
    if (b.goal !== t || !b.way.length || (b.was && Math.hypot(f.x - b.was[0], f.z - b.was[1]) < 0.12)) {
      if (b.was && Math.hypot(f.x - b.was[0], f.z - b.was[1]) < 0.12) { b.stuck++; (b.where ??= {})[Math.round(f.x) + ',' + Math.round(f.z)] = 1; b.held = (b.held ?? 0) + 1; if (b.held > 6) player.yaw += 1.3; } else b.held = 0;
      b.goal = t; b.way = hunt.ground.path(f.x, f.z, t[0], t[1], 2) ?? [];
    } else b.held = 0;
    while (b.way.length > 1 && Math.hypot(b.way[0][0] - f.x, b.way[0][1] - f.z) < 0.9) b.way.shift();
    const n = b.way[0] ?? t;
    if ((b.held ?? 0) <= 6) player.yaw = Math.atan2(-(n[0] - f.x), -(n[1] - f.z));
    player.setTouchMovement(1, 0);
    player.setTouchRunning(hunt.about && hunt.hunter.mood === 'chase');
    b.was = [f.x, f.z];
    __us.step(0.2, 30);
    const s = hunt.story.chapter + '/' + (hunt.about ? hunt.hunter.mood : '-');
    if (s !== b.lastBeat) { b.lastBeat = s; b.log.push(s + ' @' + Math.round(f.x) + ',' + Math.round(f.z)); }
  }
  return { chapter: hunt.story.chapter, asking: hunt.panel.asking, at: [Math.round(player.feet.x), Math.round(player.feet.z)], health: Math.round(hunt.body.health), caught: hunt.caught, deaths: hunt.story.deaths, mira: hunt.about ? Math.round(hunt.mira.distance(player.feet)) : null, stuck: b.stuck, where: Object.keys(b.where ?? {}).slice(0, 8).join(' ') };
};`;

async function play(name: string): Promise<string[]> {
  const bad: string[] = [];
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const began = Date.now();
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => bad.push(String((e as Error).stack ?? e).slice(0, 500)));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) bad.push(m.text().slice(0, 400)); });
    await page.setViewport(SHOTS ? { width: 1280, height: 720 } : { width: 480, height: 270 });
    for (let k = 0; ; k++) {
      try {
        await page.goto('http://localhost:5180/?debug&jakt&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
        await new Promise((r) => setTimeout(r, 1000));
        await page.click('#start');
        await page.waitForFunction('window.__us', { timeout: 20_000 });
        break;
      } catch (err) { if (k) throw err; }
    }
    await page.evaluate(BOT);
    type State = { chapter: string; asking: boolean; at: number[]; health: number; caught: number; deaths: number; mira: number | null; stuck: number };
    let s: State | null = null, shot = 0;
    const snap = async () => { if (SHOTS) await page.screenshot({ path: `shots/hunt/${name}-${String(shot++).padStart(2, '0')}.png` }); };
    const click = async (n: number) => { await page.evaluate(`document.querySelectorAll('.hunt-card button')[${n}].click()`); await new Promise((r) => setTimeout(r, 200)); };
    for (let t = 0; t < 700; t += 4) {
      s = (await page.evaluate('__play(4)')) as State;
      if (t % 12 === 0) await snap();
      if (name === 'lose' && s.chapter === 'hunted') {
        await page.evaluate(`__us.hunt.body.down || __us.hunt.strike({ x: 4, y: 3, z: 4, damage: 100, low: true })`);
        await page.evaluate('__us.step(6, 30)');
        await new Promise((r) => setTimeout(r, 900));
      }
      if (s.asking) break;
      // The dark between two places runs on the clock on the wall.
      await new Promise((r) => setTimeout(r, s!.chapter === 'label' ? 500 : 15));
    }
    await snap();
    const log = (await page.evaluate('__bot.log.join("  ")')) as string;
    console.log(`${name}: ${JSON.stringify(s)} ${Math.round((Date.now() - began) / 1000)} s\n   ${log}`);
    if (!s?.asking) return [...bad, `${name}: never came to its end`];
    if (name === 'lose') {
      if (s.deaths < 1 && s.chapter !== 'lost') bad.push('lose: no loss');
      await click(0);
      if (((await page.evaluate('__us.hunt.story.chapter')) as string) !== 'hunted') bad.push('lose: no second try');
    } else {
      await click(Number(name));
      await page.evaluate('__us.step(1, 30)');
      const end = (await page.evaluate('({ n: __us.hunt.ending, night: __us.hunt.night?.act, ally: __us.hunt.ally, deed: __us.hunt.tale.deed, chapter: __us.hunt.story.chapter })')) as { n: number; night?: string; ally: boolean; deed: string; chapter: string };
      await snap();
      // Whatever is done with the parcel the night follows (`hunt-night.ts`); only who is on one's side differs.
      if (end.n !== Number(name) || end.night !== 'call' || end.ally !== (name === '2') || end.deed !== ['left', 'opened', 'thrown'][end.n] || end.chapter !== 'done') bad.push(`${name}: ended wrong ${JSON.stringify(end)}`);
      // And from the start again.
      await page.evaluate('__us.hunt.restart()');
      await new Promise((r) => setTimeout(r, 900));
      const again = (await page.evaluate('({ c: __us.hunt.story.chapter, x: __us.player.feet.x })')) as { c: string; x: number };
      if (again.c !== 'fetch' || Math.abs(again.x - 66) > 4) bad.push(`${name}: no new start ${JSON.stringify(again)}`);
    }
    return bad;
  } catch (err) {
    return [...bad, `${name}: ${String(err).slice(0, 400)}`];
  } finally {
    // Under Bun the closing can wait for ever when several browsers were opened at once.
    await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]);
  }
}

const failures = (await Promise.all((only ? [only] : ['0', '1', '2', 'lose']).map(play))).flat();
for (const f of new Set(failures)) console.log('FAIL', f);
if (failures.length) process.exit(1);
console.log('The hunt comes to every one of its ends.');
process.exit(0);
