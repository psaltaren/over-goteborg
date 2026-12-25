// Every blow by itself on the practice ground (`?jakt&labb`), with `bun run dev` running: `bun scripts/hunt-moves.ts`.
// The quick ones and the third of them, the thrust, the sweep, the leap, the end of one who lies there, arms put up in
// time, a player with no breath left, and what the others learn. Pictures in shots/hunt/moves/.

import { mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = 'shots/hunt/moves';
mkdirSync(OUT, { recursive: true });
const TOOLS = `(() => {
  const { hunt, player } = __us, f = player.feet, h = hunt.horde, T = window.__m = { hits: [], ends: [] };
  T.step = (s, each, rate = 60) => { for (let i = 0; i < Math.round(s * rate); i++) { hunt.crowd?.clear(); each?.(i); __us.step(1 / rate, rate); } };
  hunt.traffic.most = hunt.traffic.kerbs = 0; hunt.traffic.cars.length = 0;
  T.home = () => { hunt.guardKey = hunt.aimKey = false; hunt.arms.stop(); hunt.arms.row = 0; hunt.counter = 0; hunt.habits.clear(); player.setTouchMovement(0, 0); player.setTouchRunning(false); player.teleport(f.clone().set(66, 18.35, -306), 0.6); player.pitch = 0; hunt.body.health = 100; hunt.breath = 1; hunt.winded = false; hunt.wanted.clear(); h.clear(); h.wait = 1e9; hunt.lab = false; T.step(1); T.hits = []; T.ends = []; };
  T.one = (far, still = true) => { const d = h.add([f.x - Math.sin(player.yaw) * far, f.z - Math.cos(player.yaw) * far]); d.walker.yaw = player.yaw; if (still) { d.mind.think = () => null; d.attack = () => null; } T.step(0.2); return d; };
  T.off = (d) => { const p = d.doll ? d.doll.middleOfHips : d.person.root.position; return Math.hypot(p.x - f.x, p.z - f.z); };
  const was = h.strike.bind(h); h.strike = (...a) => { T.hits.push({ blow: hunt.arms.swinging, third: hunt.arms.third, part: a[1], force: Math.round(a[4]), push: Math.round(a[5]) }); return was(...a); };
  const died = h.yard.died; h.yard.died = (d, how) => { T.ends.push(how); died(d, how); };
  T.cam = (side = 2.6, ahead = 0.8, high = 1.4, at = 1) => { const c = player.camera, y = player.yaw, x = f.x - Math.sin(y) * ahead, z = f.z - Math.cos(y) * ahead; hunt.debugCam = () => { c.position.set(x + Math.cos(y) * side, f.y + high, z - Math.sin(y) * side); c.lookAt(x, f.y + at, z); }; };
})()`;
const bad: string[] = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => bad.push(String((e as Error).stack ?? e).slice(0, 500)));
  await page.setViewport({ width: 960, height: 600 });
  await page.goto('http://localhost:5180/?debug&jakt&labb&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 1000));
  await page.click('#start');
  await page.waitForFunction('window.__us?.hunt?.horde && window.__us.hunt.crowd', { timeout: 40_000 });
  await page.evaluate(TOOLS);
  const run = async <T>(js: string) => (await page.evaluate(`(() => { const { hunt, player } = __us, h = hunt.horde, f = player.feet, T = __m; ${js} })()`)) as T;
  const film = async (name: string, begin: string, times: number[], cam = 'T.cam()') => { await run(begin); let at = 0; for (const [i, t] of times.entries()) { await run(`T.step(${t - at}); ${cam}; __us.step(1 / 960, 60)`); at = t; writeFileSync(`${OUT}/${name}-${i}.jpg`, await page.screenshot({ type: 'jpeg', quality: 80 })); await run('hunt.debugCam = null'); } };
  const want = (name: string, ok: boolean, got: unknown) => { console.log(`${ok ? 'ok ' : 'BAD'} ${name}: ${JSON.stringify(got)}`); if (!ok) bad.push(name); };
  type Hit = { blow: string; third: boolean; part: string; force: number; push: number };

  const three = await run<{ begun: string[]; hits: Hit[] }>(`T.home(); const d = T.one(1.1), begun = []; d.wounds.take = () => ({ dead: false, off: null, lame: false }); d.balance.push = () => 'stands'; for (let i = 0; i < 4; i++) { hunt.attack(); hunt.arms.release(); begun.push(hunt.arms.swinging + (hunt.arms.third ? '!' : '')); T.step(0.62); } return { begun, hits: T.hits };`);
  const plain = three.hits.filter((t) => !t.third), hard = three.hits.find((t) => t.third);
  want('from side to side, and the third in a row is the hard one', three.begun.join() === 'left,right,left!,right' && !!hard && hard.force > (1.25 * plain.reduce((n, t) => n + t.force, 0)) / plain.length, three);

  const stab = await run<{ blows: string[]; far: number; dead: number; off: number[] }>(`const out = { blows: [], far: 0, dead: 0, off: [] }; for (let i = 0; i < 10; i++) { T.home(); const d = T.one(0.95 + i * 0.03), was = T.off(d); player.setTouchMovement(-1, 0); T.step(0.05); hunt.attack(); hunt.arms.release(); out.blows.push(hunt.arms.swinging); T.step(0.6); const now = T.off(d); out.off.push(+(now - was).toFixed(2)); if (now - was > 0.55) out.far++; if (d.dead) out.dead++; } return out;`);
  want('backing off it is a thrust, and gives room', stab.blows.every((b) => b === 'stab') && stab.far >= 8 && stab.dead <= 1, stab);

  const sweep = await run<{ blows: string[]; down: number; dead: number; parts: string[] }>(`const out = { blows: [], down: 0, dead: 0, parts: [] }; for (let i = 0; i < 10; i++) { T.home(); const d = T.one(1 + (i % 4) * 0.08); player.setTouchMovement(0, i % 2 ? 1 : -1); T.step(0.05); hunt.attack(); hunt.arms.release(); player.setTouchMovement(0, 0); out.blows.push(hunt.arms.swinging); T.step(0.6); if (d.doll) out.down++; if (d.dead) out.dead++; out.parts.push(T.hits.at(-1)?.part); } return out;`);
  want('stepping aside it goes low, and fells', sweep.blows.every((b) => b === 'sweep') && sweep.down >= 8 && sweep.dead <= 1, sweep);

  const leap = await run<{ blows: string[]; hit: number; dead: number; breath: number; up: number }>(`const out = { blows: [], hit: 0, dead: 0, breath: 0, up: 0 }; for (let i = 0; i < 10; i++) { T.home(); const d = T.one(6.2); player.setTouchRunning(true); player.setTouchMovement(1, 0); let n = 0; while (T.off(d) > 3.1 && n++ < 120) T.step(1 / 60); const b = hunt.breath; hunt.attack(); hunt.arms.release(); out.blows.push(hunt.arms.swinging); player.setTouchMovement(0, 0); out.breath += (b - hunt.breath) / 10; T.step(0.8, () => { out.up = Math.max(out.up, hunt.me.root.position.y - f.y); }); if (T.hits.length) out.hit++; if (d.dead) out.dead++; } return out;`);
  want('out of a run it is a leap, off the ground and home', leap.blows.every((b) => b === 'leap') && leap.hit >= 8 && leap.dead >= 6 && leap.up > 0.25 && leap.breath > 0.1, leap);

  const finish = await run<{ blows: string[]; dead: number; ends: string[] }>(`const out = { blows: [], dead: 0, ends: [] }; for (let i = 0; i < 10; i++) { T.home(); const d = T.one(1.2 + (i % 5) * 0.1); d.fall({ x: (i % 3 - 1) * 0.6, y: 0.2, z: 0.4, damage: 0, low: false }); d.lies = 30; T.step(1.8); player.yaw = Math.atan2(-(d.doll.points[4].x - f.x), -(d.doll.points[4].z - f.z)); hunt.attack(); hunt.arms.release(); out.blows.push(hunt.arms.swinging); T.step(0.9); if (d.dead) out.dead++; out.ends.push(...T.ends); } return out;`);
  want('one who lies there is ended', finish.blows.every((b) => b === 'finish') && finish.dead >= 9 && finish.ends.every((e) => e === 'finish'), finish);

  const spent = await run<{ held: string; aside: string; run: string }>(`const go = (f0, s0, running, hold) => { T.home(); T.one(running ? 3 : 1.1); hunt.breath = 0.02; player.setTouchRunning(running); player.setTouchMovement(f0, s0); __us.step(1 / 60, 60); hunt.breath = 0.02; hunt.attack(); if (hold) { T.step(0.4, () => { hunt.breath = 0.02; }); } const b = hunt.arms.swinging; hunt.arms.release(); return b; }; return { held: go(0, 0, false, true), aside: go(0, 1, false, false), run: go(1, 0, true, false) };`);
  want('with no breath only the quick ones are left', Object.values(spent).every((b) => b === 'left' || b === 'right'), spent);

  // Arms up just before the hands close, and long before.
  const parry = await run<{ early: number; reels: number[]; blow: string[]; quick: number[]; dead: number; late: number; held: number }>(`const out = { early: 0, reels: [], blow: [], quick: [], dead: 0, late: 0, held: 0 }; for (let i = 0; i < 8; i++) { T.home(); const d = T.one(0.9), n = hunt.parries; hunt.guardKey = true; T.step(0.2); hunt.grabbed(d); if (hunt.parries > n) out.early++; out.reels.push(+d.reels.toFixed(1)); hunt.guardKey = false; T.step(0.05); hunt.attack(); hunt.arms.release(); out.blow.push(hunt.arms.swinging); let t = 0; while (!T.hits.length && t < 1) { T.step(1 / 60); t += 1 / 60; } out.quick.push(+t.toFixed(2)); T.step(0.3); if (d.dead) out.dead++; (out.took ??= []).push(T.hits[0] ? T.hits[0].part + T.hits[0].force : '-'); }
    for (let i = 0; i < 4; i++) { T.home(); const d = T.one(0.9), n = hunt.parries; hunt.guardKey = true; T.step(0.9); hunt.grabbed(d); if (hunt.parries > n) out.late++; if (hunt.hands.size) out.held++; } return out;`);
  want('arms up in time throw it off, and what follows is quick and hard', parry.early === 8 && parry.reels.every((r) => r > 1.4) && parry.blow.every((b) => b === 'over') && parry.quick.every((q) => q < 0.4) && parry.dead >= 6, parry);
  want('too early they only hold it off', parry.late === 0 && parry.held === 0, { late: parry.late, held: parry.held });

  // What they learn: the arms before the head take what was meant for it.
  const learnt = await run<{ open: number; wary: number; lesson: string }>(`const go = (wary) => { let head = 0; for (let i = 0; i < 24; i++) { T.home(); const d = T.one(1.0 + (i % 4) * 0.05); d.mind.mood = 'hunts'; d.mind.goal = [f.x, f.z]; d.mind.own.leg = 'l'; if (wary) for (let k = 0; k < 14; k++) hunt.habits.blow(); hunt.learn = () => {}; h.lesson = wary ? 'arms' : null; T.step(0.9); hunt.attack(); hunt.arms.release(); T.step(0.4); delete hunt.learn; h.lesson = null; if (T.hits[0]?.part === 'head') head++; } return head; }; const open = go(false), wary = go(true); for (let k = 0; k < 14; k++) hunt.habits.blow(); return { open, wary, lesson: hunt.habits.lesson };`);
  want('those who have learnt keep their arms before their heads', learnt.open >= 18 && learnt.wary <= learnt.open / 2 && learnt.lesson === 'arms', learnt);

  await film('stab', `T.home(); T.one(1.05); player.setTouchMovement(-1, 0); T.step(0.05); hunt.attack(); hunt.arms.release();`, [0.08, 0.2, 0.26, 0.6]);
  await film('sweep', `T.home(); T.one(1.05); player.setTouchMovement(0, 1); T.step(0.05); hunt.attack(); hunt.arms.release();`, [0.18, 0.3, 0.4, 0.8]);
  await film('leap', `T.home(); const d = T.one(6.2); player.setTouchRunning(true); player.setTouchMovement(1, 0); let n = 0; while (T.off(d) > 3.1 && n++ < 120) T.step(1 / 60); hunt.attack(); hunt.arms.release(); player.setTouchMovement(0, 0);`, [0.14, 0.28, 0.4, 0.7], 'T.cam(3.4, 1, 1.4, 1)');
  await film('finish', `T.home(); const d = T.one(1.3); d.fall({ x: 0, y: 0.2, z: 0.4, damage: 0, low: false }); d.lies = 30; T.step(1.8); player.yaw = Math.atan2(-(d.doll.points[4].x - f.x), -(d.doll.points[4].z - f.z)); hunt.attack(); hunt.arms.release();`, [0.2, 0.34, 0.5, 0.9]);
  await film('wary', `T.home(); const d = T.one(1.6); d.mind.mood = 'hunts'; d.mind.own.leg = 'l'; hunt.learn = () => {}; h.lesson = 'arms';`, [0.9]);
} catch (err) { bad.push(String((err as Error).stack ?? err).slice(0, 700)); } finally { await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]); }
for (const b of bad) console.log('FAIL', b);
process.exit(bad.length ? 1 : 0);
