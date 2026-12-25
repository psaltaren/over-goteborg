// The police of the hunt (`?jakt`), with `bun run dev` running: `bun scripts/hunt-police.ts`, `--touch` as on a phone.
// Someone who saw it rings, and can be stopped; a hold that can be torn loose from, two that all but cannot; blows that
// are turned aside, and the way past them; taken, and on one's feet again after it, also at night with the pistol; one
// of the dead that makes them let go; and the voices, with their button. Pictures in shots/hunt/police/.

import { mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = 'shots/hunt/police', TOUCH = process.argv.includes('--touch');
mkdirSync(OUT, { recursive: true });

const TOOLS = `(() => {
  const { hunt, player } = __us, f = player.feet, crowd = hunt.crowd;
  const T = window.__p = { still: null };
  T.step = (s, each) => { for (let i = 0; i < s * 30; i++) { if (each?.(i) === false) return i / 30; __us.step(1 / 30, 30); } return s; };
  T.put = (a, d, side = 0) => { const s = Math.sin(player.yaw), c = Math.cos(player.yaw); a.walker.x = f.x - s * d + c * side; a.walker.z = f.z - c * d - s * side; a.walker.speed = 0; if (!a.doll) a.person.root.position.set(a.walker.x, a.y, a.walker.z); };
  T.face = (a) => { player.yaw = Math.atan2(-(a.walker.x - f.x), -(a.walker.z - f.z)); hunt.me.root.rotation.y = player.yaw + Math.PI; };
  T.free = () => { for (const a of crowd.police) a.remove(); crowd.police.length = 0; };
  // Cars come by here since 25 December, and one that hits the player ends the scene: scripts/hunt-folk.ts and hunt-streets.ts have the traffic.
  hunt.traffic.most = hunt.traffic.kerbs = 0; hunt.traffic.cars.length = 0;
  T.home = () => { hunt.quiet(); hunt.wanted.clear(); T.free(); hunt.guardKey = false; hunt.guardFor = 0; hunt.counter = 0; player.setTouchMovement(0, 0); player.setTouchRunning(false); player.teleport(f.clone().set(66, 18.35, -306), 0.6); hunt.body.health = 100; hunt.breath = 1; for (const m of crowd.minds) { m.scared = 0; m.actor.fighter.calm(); } T.step(0.4); };
  // So many officers, brought here from where they came into the street.
  T.police = (n) => { hunt.wanted.heat = [0, 1, 3, 6][n]; hunt.wanted.unseen = 0; T.step(20, () => { hunt.wanted.unseen = 0; for (const [i, a] of crowd.police.entries()) T.put(a, 9 + i * 2, i * 3); return crowd.police.length < n; }); return crowd.police; };
  T.car = () => { player.teleport(f.clone().set(394.2, 18.35, -352), 0); T.step(1, () => { hunt.horde.clear(); hunt.body.health = 100; }); const c = hunt.patrolCar; if (c) player.teleport(f.clone().set(c.x + 2.4, 18.35, c.z), 0); T.step(0.2, () => { hunt.horde.clear(); }); T.seen = JSON.stringify({ act: hunt.night?.act, car: c && [c.x, c.z], at: [f.x, f.y, f.z] }); };
  T.someone = () => crowd.minds.filter((m) => !m.actor.helpless);
  T.side = () => { const c = player.camera, y = player.yaw; hunt.debugCam = () => { c.position.set(f.x - Math.sin(y) * 0.5 + Math.cos(y) * 2.8, f.y + 1.5, f.z - Math.cos(y) * 0.5 - Math.sin(y) * 2.8); c.lookAt(f.x - Math.sin(y) * 0.5, f.y + 1.05, f.z - Math.cos(y) * 0.5); }; };
})()`;

const bad: string[] = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => bad.push(String((e as Error).stack ?? e).slice(0, 500)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) bad.push(m.text().slice(0, 400)); });
  await page.setViewport(TOUCH ? { width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1280, height: 720 });
  await page.goto('http://localhost:5180/?debug&jakt&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 1000));
  await page.click('#start');
  await page.waitForFunction('window.__us?.hunt?.crowd', { timeout: 40_000 });
  await page.evaluate(TOOLS);
  await page.evaluate('__p.home(); __p.step(8)');
  const picture = async (name: string) => writeFileSync(`${OUT}/${TOUCH ? 'touch-' : ''}${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 80 }));
  const run = async <T>(js: string) => (await page.evaluate(`(() => { const { hunt, player } = __us, T = __p, f = player.feet, crowd = hunt.crowd; ${js} })()`)) as T;
  const want = (name: string, ok: boolean, got: unknown) => { console.log(`${ok ? 'ok ' : 'BAD'} ${name}: ${JSON.stringify(got)}`); if (!ok) bad.push(name); };
  const pressed = async (n = 0) => { await page.waitForSelector('.hunt-card:not([hidden]) button', { timeout: 8000 }); await picture(`card-${n}`); await page.click('.hunt-card:not([hidden]) button'); await page.waitForFunction('!__us.hunt.taking && !__us.hunt.waking', { timeout: 15_000 }); };

  // The voices: heard on the phone, and shut up by the button.
  // A debug page is silent until it is resumed.
  await page.evaluate('__us.hunt.stage.hud.resumeButton.click()');
  await new Promise((r) => setTimeout(r, 400));
  await run(`hunt.message('chase');`);
  const speaking = await page.waitForFunction('__us.hunt.voices.speaking', { timeout: 8000 }).then(() => true, () => false);
  await picture('1-voice');
  const wave = await page.evaluate(`getComputedStyle(document.querySelector('.hunt-wave')).display`);
  want('the switchboard is heard, and the picture shows it', speaking && wave !== 'none', { speaking, wave });
  const press = async () => { await page.click('.hunt-mute'); await new Promise((r) => setTimeout(r, 120)); return page.evaluate(`[document.querySelector('.hunt-mute').getAttribute('aria-pressed'), localStorage.getItem('over-goteborg:jakt-ljud')].join()`); };
  // With the mouse held by the game it is the key; without, the button itself.
  const key = async () => { await page.keyboard.press('KeyM'); await new Promise((r) => setTimeout(r, 120)); return page.evaluate(`document.querySelector('.hunt-mute').getAttribute('aria-pressed')`); };
  const keys = [await key(), await key()].join();
  want('and the key does the same', keys === 'false,true', keys);
  await page.evaluate('document.exitPointerLock()');
  await new Promise((r) => setTimeout(r, 200));
  const off = await press(), on = await press();
  want('the button turns the sound off and on, and is remembered', off === 'false,off' && on === 'true,on', { off, on });

  // Someone saw it: nothing until they have rung.
  const rung = await run<{ rings: boolean; before: number; after: number; took: number }>(`T.home(); const [a, b] = T.someone(); T.put(a.actor, 1); T.put(b.actor, 9, 3); b.rest = 9; hunt.crime('hit', a.actor); const rings = !!hunt.witness.who, before = hunt.wanted.stars; const took = T.step(20, () => !hunt.wanted.stars); return { rings, before, after: hunt.wanted.stars, took };`);
  want('a star once someone has rung, not before', rung.rings && rung.before === 0 && rung.after === 1 && rung.took > 10, rung);
  await run(`T.home(); const [a, b] = T.someone(); T.put(b.actor, 7, 0.5); b.rest = 9; for (const m of T.someone().slice(2)) T.put(m.actor, 34, 8); T.put(a.actor, 33); hunt.crime('hit', a.actor); T.step(2); T.face(hunt.witness.who ?? b.actor); T.step(0.1);`);
  await new Promise((r) => setTimeout(r, 200));
  await picture('2-rings');
  const cut = await run<{ rang: boolean; stars: number; still: boolean }>(`const who = hunt.witness.who; T.put(who ?? T.someone()[0].actor, 1.2); T.step(8); return { rang: !!who, stars: hunt.wanted.stars, still: !!hunt.witness.who };`);
  want('whoever rings can be stopped by going up to them', cut.rang && !cut.stars && !cut.still, cut);
  const alone = await run<{ who: boolean; stars: number }>(`T.home(); const kept = crowd.minds.splice(0); hunt.crime('theft'); T.step(1); const r = { who: !!hunt.witness.who, stars: hunt.wanted.stars }; crowd.minds.push(...kept); return r;`);
  want('nobody saw it, nobody knows', !alone.who && !alone.stars, alone);
  const seen = await run<{ stars: number }>(`T.home(); const [o] = T.police(1); T.put(o, 8); T.step(0.2); hunt.wanted.clear(); hunt.crime('hit'); return { stars: hunt.wanted.stars };`);
  want('an officer who sees it needs no telephone', seen.stars === 1, seen);

  // Held by one: torn loose in time, and it costs.
  const seize = (n: number) => `T.home(); T.police(${n}); crowd.police.forEach((a, i) => T.put(a, i ? -1.2 : 1.2, i * 0.4)); T.step(3, () => !hunt.cuffs);`;
  await run(`${seize(1)} T.step(0.4); T.side(); __us.step(1 / 60, 60);`);
  await new Promise((r) => setTimeout(r, 100));
  await picture('3-held');
  await run('hunt.debugCam = null;');
  const loose = await run<{ held: boolean; took: number; taken: boolean; heat: number; reels: number }>(`${seize(1)} const held = !!hunt.cuffs, was = hunt.wanted.heat; let n = 0; const took = T.step(6, (i) => { if (i % 5 === 0) hunt.punch(); return !!hunt.cuffs; }); return { held, took, taken: hunt.taking, heat: hunt.wanted.heat - was, reels: crowd.police[0]?.reels ?? 0 };`);
  want('torn loose from one, and it counts', loose.held && loose.took > 0.8 && loose.took < 3.5 && !loose.taken && loose.heat >= 1 && loose.reels > 0, loose);
  // Two: too late, and then on with it.
  const two = await run<{ held: boolean; taking: boolean }>(`${seize(2)} hunt.phones = 2; const held = !!hunt.cuffs; T.step(6, (i) => { if (crowd.police[1]) T.put(crowd.police[1], -1, 0.3); if (i % 5 === 0 && hunt.cuffs) hunt.punch(); return !hunt.taking; }); return { held, taking: hunt.taking };`);
  await new Promise((r) => setTimeout(r, 150));
  await picture('4-taken');
  want('two are too many', two.held && two.taking, two);
  await pressed(1);
  const again = await run<{ moved: number; phones: number; stars: number; police: number; crowbar: boolean; card: boolean; word: boolean }>(`const x = f.x, z = f.z; player.setTouchMovement(1, 0); T.step(1.5); player.setTouchMovement(0, 0); return { moved: Math.hypot(f.x - x, f.z - z), phones: hunt.phones, stars: hunt.wanted.stars, police: crowd.police.length, crowbar: hunt.arms.crowbar !== false, card: !document.querySelector('.hunt-card').hidden, word: document.querySelector('.hunt-dead').classList.contains('is-taken') };`);
  want('free again, and able to walk', again.moved > 1 && !again.phones && !again.stars && !again.police && !again.card && !again.word, again);

  // Blows: some are turned, and one that follows a parry never is.
  const blows = await run<{ landed: number; open: number }>(`T.home(); const [o] = T.police(1); let landed = 0, open = 0; const n = 40;
    const blow = (first) => { o.fighter.left = 9; o.fighter.calm(); o.reels = 0; hunt.counter = first ? 1 : 0; T.put(o, 1); T.face(o); o.walker.yaw = Math.atan2(f.x - o.walker.x, f.z - o.walker.z); const was = o.fighter.left; hunt.land(); return was - o.fighter.left; };
    for (let i = 0; i < n; i++) { if (blow(false) > 0) landed++; if (blow(true) >= 2) open++; } return { landed: landed / n, open: open / n };`);
  want('about every other blow is turned aside, none after a parry', blows.landed > 0.25 && blows.landed < 0.75 && blows.open === 1, blows);
  const parried = await run<{ parries: number; reels: number }>(`T.home(); const [o] = T.police(1); T.put(o, 1.1); T.face(o); o.walker.yaw = Math.atan2(f.x - o.walker.x, f.z - o.walker.z); hunt.cuffs = hunt.officer = null; const was = hunt.parries; hunt.guardFor = 0; hunt.guardKey = true; hunt.guardFor = 0.3; hunt.upFor = 0; const state = { guarding: hunt.guarding, driving: !!hunt.driving, waking: hunt.waking, down: !!hunt.body.down, rising: !!hunt.body.rising, lawful: hunt.lawful(o), turn: +(hunt.me.root.rotation.y - o.walker.yaw).toFixed(2) }; hunt.hurtBy(o); hunt.guardKey = false; return { parries: hunt.parries - was, reels: o.reels, ...state };`);
  want('the baton met in time leaves them open', parried.parries === 1 && parried.reels > 0, parried);
  const down = await run<{ down: boolean; pieces: number; up: number }>(`T.home(); const [o] = T.police(1); T.put(o, 1); T.face(o); for (let i = 0; i < 12 && !o.doll; i++) { hunt.counter = 1; o.reels = 0; T.put(o, 1); T.face(o); hunt.land(); T.step(0.1); } const down = !!o.doll, up = T.step(15, () => { hunt.cuffs = hunt.officer = null; hunt.body.health = 100; return !!o.doll; }); return { down, up, pieces: 0 };`);
  // Another comes while they lie there, and may not take the player in this scene: the night after it would wait for the card.
  // Until 25 December they got up after nine seconds; whoever played it took that for new ones coming.
  want('beaten down, and stays there', down.down && down.up > 14, down);

  // At night, when the pistol is gone from their car: one comes for it, is met by one of the dead, and takes one once.
  await page.evaluate('__us.hunt.fall("call"); __us.hunt.night.go("brunn")');
  await page.waitForFunction('__us.hunt.night?.act === "brunn" && __us.hunt.horde && !__us.hunt.waking', { timeout: 40_000 });
  const night = await run<{ gun: boolean; act: string; police: number; seen: string }>(`T.home(); T.car(); if (hunt.gunHere) hunt.use(); T.step(0.2); const gun = hunt.arms.gun.owned; T.step(24, () => { hunt.body.health = 100; hunt.cuffs = null; for (const d of hunt.horde.up) d.walker.speed = 0; return crowd.police.length < 1; }); return { gun, act: hunt.night.act, police: crowd.police.length, seen: T.seen };`);
  want('the pistol is missed, and someone comes for it', night.gun && night.act === 'station' && night.police === 1, night);
  const lured = await run<{ held: boolean; let: boolean; taking: boolean }>(`const o = crowd.police[0]; hunt.horde.clear(); hunt.wanted.unseen = 0; T.put(o, 1.1); T.step(2, () => { hunt.horde.clear(); hunt.body.health = 100; return !hunt.cuffs; }); const held = !!hunt.cuffs; const d = hunt.horde.add([o.walker.x + 1.5, o.walker.z + 1]); T.step(0.3); const r = { held, let: !hunt.cuffs, taking: hunt.taking }; hunt.horde.clear(); return r;`);
  want('one of the dead beside them makes them let go', lured.held && lured.let && !lured.taking, lured);
  const wrist = await run<{ taking: boolean }>(`hunt.wanted.unseen = 0; if (!crowd.police.length) T.police(1); T.put(crowd.police[0], 1.1); T.step(9, () => { hunt.horde.clear(); hunt.body.health = 100; hunt.wanted.unseen = 0; return !hunt.taking; }); return { taking: hunt.taking };`);
  await pressed(2);
  const back = await run<{ act: string; gun: boolean; near: number; armed: string; moved: number }>(`const at = Math.hypot(f.x - 394.2, f.z + 357.4), x = f.x, z = f.z, gun = hunt.arms.gun.owned, act = hunt.night.act; player.setTouchMovement(1, 0); T.step(1.5, () => { hunt.horde.clear(); hunt.body.health = 100; }); const moved = Math.hypot(f.x - x, f.z - z); player.setTouchMovement(0, 0); T.car(); if (hunt.gunHere) hunt.use(); T.step(0.2); return { act, gun, near: Math.round(at), moved, armed: hunt.night.act + ' ' + hunt.arms.gun.owned }; `);
  want('taken at night: the pistol is in their car again, and can be fetched', wrist.taking && back.act === 'brunn' && !back.gun && back.moved > 1 && back.armed === 'station true', { ...wrist, ...back });
} catch (e) { bad.push(String((e as Error).stack ?? e)); } finally {
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]);
}
for (const b of bad) console.log('!!', b);
process.exit(bad.length ? 1 : 0);
