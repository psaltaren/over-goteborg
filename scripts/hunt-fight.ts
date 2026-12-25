// Runs into people, fights and is held in the hunt (`?jakt`), with `bun run dev` running: `bun scripts/hunt-fight.ts`.
// The police are kept out of it, since they would end each fight. Fails if two people ever stand in each other, if blows do not count, or if the page logs an error. Pictures of it in
// shots/hunt/fight/.

import { mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = 'shots/hunt/fight';
mkdirSync(OUT, { recursive: true });

/** In the page: someone put before the player, and what is measured while things go on. */
const TOOLS = `(() => {
  const { hunt, player } = __us, f = player.feet;
  const T = window.__fight = { least: 9, law: false };
  T.face = (a) => { player.yaw = Math.atan2(-(a.walker.x - f.x), -(a.walker.z - f.z)); };
  T.gap = () => { const all = [...hunt.crowd.everyone(), ...(hunt.about ? [hunt.mira] : [])].filter((a) => !a.doll); let m = 9;
    all.forEach((a, i) => { m = Math.min(m, Math.hypot(a.walker.x - f.x, a.walker.z - f.z)); all.slice(i + 1).forEach((b) => { m = Math.min(m, Math.hypot(a.walker.x - b.walker.x, a.walker.z - b.walker.z)); }); }); return m; };
  T.put = (a, d) => { const x = f.x - Math.sin(player.yaw) * d, z = f.z - Math.cos(player.yaw) * d; a.walker.x = x; a.walker.z = z; a.walker.speed = 0; };
  T.step = (s, each) => { for (let i = 0; i < s * 30; i++) { each?.(i); __us.step(1 / 30, 30); T.least = Math.min(T.least, T.gap()); if (!T.law) hunt.crowd.clear(); } };
  // The street before the station has cars in it since 25 December: these scenes are about blows.
  hunt.traffic.most = hunt.traffic.kerbs = 0; hunt.traffic.cars.length = 0;
  T.stop = () => { player.setTouchMovement(0, 0); player.setTouchRunning(false); };
  T.home = () => { T.stop(); player.teleport(f.clone().set(66, 18.35, -306), 0.6); hunt.body.health = 100; hunt.wanted.clear(); T.step(0.5); };
  // Seen from the side, both of them in the picture.
  T.side = () => { const c = player.camera, y = player.yaw; hunt.debugCam = () => { c.position.set(f.x - Math.sin(y) * 0.5 + Math.cos(y) * 2.6, f.y + 1.45, f.z - Math.cos(y) * 0.5 - Math.sin(y) * 2.6); c.lookAt(f.x - Math.sin(y) * 0.5, f.y + 1, f.z - Math.cos(y) * 0.5); }; };
  // What the police hear of takes a while: what counts here is how many things there are to tell.
  const tell = hunt.crime.bind(hunt); T.crimes = 0; hunt.crime = (...a) => { T.crimes++; tell(...a); };
  T.someone = () => hunt.crowd.minds.find((m) => !m.actor.helpless);
})()`;

const bad: string[] = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => bad.push(String((e as Error).stack ?? e).slice(0, 500)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) bad.push(m.text().slice(0, 400)); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto('http://localhost:5180/?debug&jakt&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 1000));
  await page.click('#start');
  await page.waitForFunction('window.__us?.hunt?.crowd', { timeout: 30_000 });
  await page.evaluate(TOOLS);
  await page.evaluate('__fight.home(); __fight.step(6)');
  const shot = async (name: string) => { await page.evaluate('__fight.side(); __us.step(1 / 60, 60)'); writeFileSync(`${OUT}/${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 80 })); await page.evaluate('__us.hunt.debugCam = null'); };
  const run = async <T>(js: string) => (await page.evaluate(`(() => { const { hunt, player } = __us, T = __fight; ${js} })()`)) as T;
  const want = (name: string, ok: boolean, got: unknown) => { console.log(`${ok ? 'ok ' : 'BAD'} ${name}: ${JSON.stringify(got)}`); if (!ok) bad.push(name); };

  // Walks straight at someone who stands there.
  const walked = await run<{ least: number; at: number }>(`T.home(); const m = T.someone(); m.rest = 9; m.to = null; T.put(m.actor, 2.4); T.least = 9; player.setTouchMovement(1, 0); T.step(1.1, () => { m.rest = 9; T.face(m.actor); }); const r = { least: T.least, at: T.gap() }; window.__m = m; return r;`);
  await shot('1-walk');
  want('walking into someone', walked.least > 0.6, walked);

  const ran = await run<{ least: number; fell: boolean }>(`T.home(); const m = T.someone(); T.put(m.actor, 5); T.least = 9; player.setTouchMovement(1, 0); player.setTouchRunning(true); let fell = false; T.step(1.1, () => { m.rest = 9; if (!fell) T.face(m.actor); fell ||= !!m.actor.doll; if (fell) T.stop(); }); return { least: T.least, fell };`);
  await shot('2-run');
  want('running into someone knocks them down', ran.fell && ran.least > 0.6, ran);

  // Blow for blow with someone who does not take it.
  // Whoever was run down there may be up again and angry by now: this is between two.
  await run(`for (const m of hunt.crowd.minds) { m.actor.fighter.calm(); m.actor.fighter.rouse = () => {}; } T.home();`);
  const fought = await run<{ wound: boolean }>(`T.home(); const m = T.someone(); T.put(m.actor, 1); m.actor.fighter.grit = 3; m.actor.fighter.left = 3; T.face(m.actor); T.step(0.2, () => { m.rest = 9; }); hunt.punch(); window.__m = m; T.crimes = 0; return { wound: true };`);
  await new Promise((r) => setTimeout(r, 260));
  await run('T.step(0.1)');
  await shot('3-punch');
  const back = await run<{ left: number; health: number; least: number }>(`const m = window.__m; m.actor.fighter.angry = 14; T.least = 9; let low = 100; T.step(5, () => { T.face(m.actor); low = Math.min(low, hunt.body.health); }); return { left: m.actor.fighter.left, health: low, least: T.least };`);
  want('a blow counts, and is answered', fought.wound && back.left === 2 && back.health < 95 && back.least > 0.6, back);
  // Nobody is hurt by a blow that is not seen to land: the hand is at the head, or the belly, when it counts.
  const seen = await run<{ blows: number; worst: number }>(`const a = window.__m.actor; let blows = 0, worst = 0, was = 100; hunt.body.health = 100; const V = player.feet.clone(), W = V.clone(); let near = 9; T.step(6, () => { T.face(a); a.fighter.angry = 14; hunt.crowd.clear(); if (a.person.fists.busy) for (const h of ['hand_l', 'hand_r']) for (const b of ['head', 'spine_02']) near = Math.min(near, a.person.bones.get(h).getWorldPosition(V).distanceTo(hunt.me.bones.get(b).getWorldPosition(W))); if (hunt.body.health < was - 5) { blows++; worst = Math.max(worst, near); near = 9; } was = hunt.body.health; if (was < 60) was = hunt.body.health = 100; }); return { blows, worst };`);
  want('their fists are seen to land', seen.blows > 1 && seen.worst < 0.35, seen);
  await run(`const m = window.__m; m.actor.fighter.angry = 14; let n = 0; T.step(3, () => { T.face(m.actor); if (!n && m.actor.person.busy) n = 1; });`);
  const kept = await run<{ health: number }>(`const m = window.__m; m.actor.fighter.angry = 14; hunt.body.health = 100; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' })); let low = 100; T.step(5, () => { T.face(m.actor); m.actor.fighter.angry = 14; low = Math.min(low, hunt.body.health); }); return { health: low };`);
  await shot('4-guard');
  await page.evaluate(`dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }))`);
  want('arms up take the worst of it', kept.health > 85 && kept.health < 100, kept);
  for (let i = 0; i < 2; i++) { await run(`const m = window.__m; T.stop(); m.actor.reels = 0; T.put(m.actor, 1); T.face(m.actor); T.step(1.2, () => { m.actor.fighter.calm(); T.face(m.actor); }); hunt.punch();`); await new Promise((r) => setTimeout(r, 260)); }
  const down = await run<{ down: boolean; crimes: number }>(`T.step(0.4); return { down: !!window.__m.actor.doll, crimes: T.crimes };`);
  await shot('5-down');
  want('three blows and down, one crime', down.down && down.crimes === 1, down);

  // Those who stand by: some stop and look, with their faces to it and none too near; and nobody is without a feeling.
  const crowd = await run<{ minds: number; watch: number; flee: number; near: number; away: number; moods: number }>(`T.home(); T.step(8); const c = hunt.crowd.minds.filter((m) => !m.actor.helpless), v = c[0]; T.put(v.actor, 1); T.face(v.actor); v.actor.fighter.left = 9; c.slice(1).forEach((m, i) => { const a = player.yaw + 0.5 + i * 0.75, d = 6.5 + (i % 3) * 1.3; m.actor.walker.place(player.feet.x - Math.sin(a) * d, player.feet.z - Math.cos(a) * d); m.scared = 0; m.watch = null; }); hunt.punch(); T.step(3, () => { T.face(v.actor); v.actor.fighter.calm(); }); const w = c.slice(1).filter((m) => m.watch); let away = 0; for (const m of w) { const k = m.actor.walker, to = Math.atan2(player.feet.x - k.x, player.feet.z - k.z) - k.yaw; away = Math.max(away, Math.abs(Math.atan2(Math.sin(to), Math.cos(to)))); } const r = { minds: c.length - 1, watch: w.length, flee: c.filter((m) => m.scared).length, near: Math.min(9, ...w.map((m) => m.actor.distance(player.feet))), away, moods: new Set(c.map((m) => m.actor.person.face.mood)).size }; window.__w = w[0]; return r;`);
  await run(`if (window.__w) { const r = window.__w.actor.person.root, c = player.camera; hunt.debugCam = () => { const y = r.rotation.y + 0.5; c.position.set(r.position.x + Math.sin(y) * 1.9, r.position.y + 1.6, r.position.z + Math.cos(y) * 1.9); c.lookAt(r.position.x, r.position.y + 1.35, r.position.z); }; __us.step(1 / 60, 60); }`);
  writeFileSync(`${OUT}/8-watching.jpg`, await page.screenshot({ type: 'jpeg', quality: 80 }));
  await page.evaluate('__us.hunt.debugCam = null');
  want('some stop and look at a fight, and some run', crowd.watch >= 1 && crowd.watch + crowd.flee >= crowd.minds - 1 && crowd.near > 3.5 && crowd.away < 0.5 && crowd.moods >= 2, crowd);
  // The one in the raincoat is not to be beaten down: most blows are turned, and the rest only drive them back.
  const coat = await run<{ fell: boolean; back: number; turned: number }>(`T.home(); hunt.about = true; hunt.hunter.let = false; let fell = false, back = 0, turned = 0; for (let i = 0; i < 30; i++) { hunt.mira.reels = 0; T.put(hunt.mira, 1); hunt.mira.person.root.position.set(hunt.mira.walker.x, hunt.mira.y, hunt.mira.walker.z); T.face(hunt.mira); hunt.me.root.rotation.y = player.yaw + Math.PI; hunt.land(i % 3 ? 'punch' : 'over'); if (hunt.mira.reels > 0) back++; else turned++; fell ||= !!hunt.mira.doll; } hunt.mira.reels = 0; hunt.about = false; return { fell, back, turned };`);
  want('the raincoat cannot be beaten down', !coat.fell && coat.back > 3 && coat.turned > 8, coat);

  // The one in the raincoat: held, torn loose; held, and not.
  const seize = `T.home(); hunt.wanted.clear(); hunt.crowd.clear(); hunt.about = true; hunt.hunter.let = true; hunt.story.chapter = 'hunted'; T.put(hunt.mira, 2.2); hunt.hunter.chase([player.feet.x, player.feet.z]); T.least = 9; T.step(2.5, () => { if (!hunt.grip) hunt.hunter.chase([player.feet.x, player.feet.z]); });`;
  const held = await run<{ grip: boolean; least: number }>(`${seize} return { grip: !!hunt.grip || hunt.caught > 0, least: T.least };`);
  await shot('6-held');
  want('held', held.grip && held.least > 0.6, held);
  const loose = await run<{ caught: number; grip: boolean; mood: string }>(`hunt.caught = 0; hunt.grip = null; hunt.hunter.reeling = 0; ${seize.replace('2.5,', '0.8,')} for (let i = 0; i < 200 && !hunt.grip; i++) { hunt.hunter.chase([player.feet.x, player.feet.z]); T.step(1 / 30); } for (let i = 0; i < 8 && hunt.grip; i++) { hunt.punch(); T.step(0.15); } return { caught: hunt.caught, grip: !!hunt.grip, mood: hunt.hunter.mood };`);
  await shot('7-loose');
  want('jerked loose', loose.caught === 0 && !loose.grip, loose);
} finally {
  // Under Bun the closing can wait for ever when several browsers were opened at once.
    await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]);
}
for (const b of bad) console.log('!!', b);
process.exit(bad.length ? 1 : 0);
