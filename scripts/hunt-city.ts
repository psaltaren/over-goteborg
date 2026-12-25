// The city as a weapon and what there is to do in it (`?jakt&labb`), with `bun run dev` running: `bun scripts/hunt-city.ts`.
// The kinds as they come and what they do, a phone thrown and followed, one lured in front of a tram, one pushed off the
// quay, the phones picked up, a grade, and a small thing done. Pictures in shots/hunt/city/. `--touch` as on a phone.

import { mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TOUCH = process.argv.includes('--touch'), OUT = `shots/hunt/city${TOUCH ? '-touch' : ''}`;
mkdirSync(OUT, { recursive: true });
const TOOLS = `(() => {
  const { hunt, player } = __us, f = player.feet, h = hunt.horde, T = window.__m = { ends: [], cries: 0, says: [] };
  // Nobody about but them, and no cars: one of those ran over whoever was on its way to the phone, one time in ten.
  T.step = (s, each, rate = 60) => { hunt.traffic.most = 0; for (let i = 0; i < Math.round(s * rate); i++) { hunt.crowd?.clear(); for (const c of [...hunt.traffic.cars]) if (!c.parked) hunt.traffic.remove(c); each?.(i); __us.step(1 / rate, rate); } };
  T.home = (x = 66, z = -306, yaw = 0.6) => { hunt.guardKey = hunt.aimKey = false; hunt.arms.stop(); player.setTouchMovement(0, 0); player.setTouchRunning(false); player.teleport(f.clone().set(x, 18.35, z), yaw); player.pitch = 0; hunt.body.health = 100; hunt.whole = 100; hunt.breath = 1; hunt.wanted.clear(); h.clear(); h.lures.length = 0; h.wait = 1e9; hunt.lab = false; if (hunt.crowd) hunt.crowd.most = 0; hunt.phones = 0; T.step(1); T.ends = []; T.cries = 0; };
  T.one = (far, kind = 'plain', side = 0) => { const s = Math.sin(player.yaw), c = Math.cos(player.yaw), d = h.add([f.x - s * far + c * side, f.z - c * far - s * side], kind); d.walker.yaw = player.yaw; return d; };
  T.off = (d) => { const p = d.doll ? d.doll.middleOfHips : d.person.root.position; return Math.hypot(p.x - f.x, p.z - f.z); };
  const died = h.yard.died; h.yard.died = (d, how) => { T.ends.push(how); died(d, how); };
  const cried = h.yard.cried; h.yard.cried = (d) => { T.cries++; cried?.(d); };
  const say = __us.hunt.stage.hud.say.bind(hunt.stage.hud); hunt.stage.hud.say = (t, s) => { T.says.push(t); say(t, s); };
  T.cam = (side = 2.6, ahead = 0.8, high = 1.4, at = 1) => { const c = player.camera, y = player.yaw, x = f.x - Math.sin(y) * ahead, z = f.z - Math.cos(y) * ahead; hunt.debugCam = () => { c.position.set(x + Math.cos(y) * side, f.y + high, z - Math.sin(y) * side); c.lookAt(x, f.y + at, z); }; };
})()`;
const bad: string[] = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => bad.push(String((e as Error).stack ?? e).slice(0, 500)));
  await page.setViewport(TOUCH ? { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 960, height: 600 });
  await page.goto('http://localhost:5180/?debug&jakt&labb&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 1000));
  await page.click('#start');
  await page.waitForFunction('window.__us?.hunt?.horde && window.__us.hunt.crowd', { timeout: 40_000 });
  await page.evaluate(TOOLS);
  const run = async <T>(js: string) => (await page.evaluate(`(() => { const { hunt, player } = __us, h = hunt.horde, f = player.feet, T = __m; ${js} })()`)) as T;
  const snap = async (name: string, cam = '') => { await run(`${cam}; __us.step(1 / 960, 60)`); writeFileSync(`${OUT}/${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 82 })); await run('hunt.debugCam = null'); };
  const want = (name: string, ok: boolean, got: unknown) => { console.log(`${ok ? 'ok ' : 'BAD'} ${name}: ${JSON.stringify(got)}`); if (!ok) bad.push(name); };

  // How far each comes in the same time, and what it takes to fell it.
  const kinds = await run<Record<string, number>>(`const out = {}; for (const k of ['plain', 'runner', 'heavy']) { T.home(); const d = T.one(14, k); d.mind.rouse([f.x, f.z], 0); let t = 0; while (T.off(d) > 2 && t < 25) { T.step(0.1, () => { d.reels = 0; }); t += 0.1; } out[k] = +t.toFixed(1); } return out;`);
  want('the runner is quickest and the heavy slowest', kinds.runner < kinds.plain * 0.75 && kinds.heavy > kinds.plain * 0.9 && kinds.heavy < 25, kinds);
  const shove = await run<Record<string, number>>(`const out = {}; for (const k of ['plain', 'heavy']) { out[k] = 0; for (let i = 0; i < 6; i++) { T.home(); const d = T.one(1.1, k); d.mind.think = () => null; d.attack = () => null; T.step(0.1); d.hit('chest', [d.walker.x, d.y + 1.3, d.walker.z], [-Math.sin(player.yaw), 0, -Math.cos(player.yaw)], 0, 85, 'light', false); T.step(0.4); if (d.doll) out[k]++; } } return out;`);
  want('what fells a plain one leaves the heavy standing', shove.plain === 6 && shove.heavy === 0, shove);
  const ride = await run<{ dead: boolean; ends: string[] }>(`T.home(); const d = T.one(5, 'heavy'); d.mind.think = () => null; d.strike({ x: 9, y: 2, z: 0, damage: 80, low: true }, Infinity); T.step(0.5); return { dead: d.dead, ends: T.ends };`);
  want('but a car does not ask', ride.dead, ride);

  const cry = await run<{ cries: number; before: number; rush: number; gaps: number; far: number; first: number }>(`T.home(); const c = T.one(10, 'caller'); c.mind.rouse([f.x, f.z], 0); const others = [T.one(20, 'plain', 3), T.one(22, 'plain', -3), T.one(21)]; for (const o of others) { o.mind.sees = () => false; } h.gaps = [20, 20]; let first = 0, before = others.filter((o) => o.mind.mood === 'hunts').length, rush = 0, far = 99; T.step(6, (i) => { if (T.cries && !first) { first = i / 60; rush = others.filter((o) => o.mind.mood === 'hunts' && o.mind.rushing > 0).length; } far = Math.min(far, T.off(c)); }); return { cries: T.cries, before, rush, gaps: h.gaps.length, far: +far.toFixed(1), first: +first.toFixed(1) };`);
  want('the caller keeps off, calls, and the others come running', cry.cries >= 1 && cry.before === 0 && cry.rush === 3 && cry.gaps === 0 && cry.far > 5.5, cry);
  const hush = await run<{ cries: number; cry: number | null }>(`T.home(); const c = T.one(10, 'caller'); T.one(20, 'plain', 3); T.one(22, 'plain', -3); c.mind.rouse([f.x, f.z], 0); let n = 0; while (c.cry === null && n++ < 400) T.step(1 / 60); const was = c.cry; c.hit('chest', [c.walker.x, c.y + 1.3, c.walker.z], [0, 0, 1], 0, 20, 'light', false); T.step(1.5); return { began: was !== null, cries: T.cries, cry: c.cry };`);
  want('struck while it looks up, it calls no one', hush.cries === 0, hush);

  const lure = await run<{ near: number[]; player: number; left: number; rest: number }>(`T.home(); hunt.phones = 2; const all = [T.one(9, 'plain', 1), T.one(10, 'runner', -2), T.one(11, 'heavy', 2)]; for (const d of all) d.mind.rouse([f.x, f.z], 0); player.yaw += 1.2; hunt.toss(); T.step(10, () => { hunt.body.health = 100; }); const l = h.lures[0]; const near = all.map((d) => l ? +Math.hypot(d.walker.x - l.p.x, d.walker.z - l.p.z).toFixed(1) : -1); const min = Math.min(...all.map(T.off)); const flew = l ? Math.hypot(l.p.x - f.x, l.p.z - f.z) : 0; T.step(8); return { near, flew: +flew.toFixed(1), player: +min.toFixed(1), left: hunt.phones, rest: h.lures.length };`);
  want('they go where the phone rings', lure.near.every((n, i) => n >= 0 && n < (i === 2 ? 7 : 2.5)) && lure.left === 1 && lure.rest === 0, lure);

  // A tram, and a phone between its rails.
  const tram = await run<{ ends: string[]; at: unknown; done: boolean; count: number }>(`T.home(); hunt.phones = 1; const ds = [0, 1, 2].map((i) => T.one(10 + i, 'plain', i - 1)); const spot = [f.x - Math.sin(player.yaw) * 11, f.z - Math.cos(player.yaw) * 11]; h.toss(f.clone().set(spot[0], 18.6, spot[1]), f.clone().set(0, 0, 0)); T.step(7); const tr = { speed: 9, sections: [{ x: spot[0] - 22, z: spot[1], dx: 1, dz: 0, hl: 7, hw: 1.3 }] }; const up = h.update.bind(h); h.update = (dt, real, prey, cars, trams, ...r) => { tr.sections[0].x += dt * 9; return up(dt, real, prey, cars, [tr], ...r); }; hunt.tasks.now = 'tram'; hunt.tasks.count = 0; hunt.arms.gun.give(1); const shots = hunt.arms.gun.spare + hunt.arms.gun.loaded; const at = ds.map((d) => [+(d.walker.x - spot[0]).toFixed(1), +(d.walker.z - spot[1]).toFixed(1), d.mind.mood]); T.step(5); delete h.update; return { ends: T.ends, at, done: hunt.tasks.done > 0, more: hunt.arms.gun.spare + hunt.arms.gun.loaded - shots };`);
  want('a tram takes those the phone drew, and the small thing is done', tram.ends.filter((e) => e === 'tram').length >= 2 && tram.done, tram);

  // The quay by the canal: x 66.5, z -414.5, the water to the west of it.
  const quay = await run<Array<{ how: string | undefined; blow: string; deep: number; loot: boolean }>>(`const out = []; const { ground } = hunt; const spots = []; for (let x = 40; x < 460; x += 1) for (let z = -480; z < -340; z += 1) { const X = Math.floor(x) + 0.5, Z = Math.floor(z) + 0.5; if (ground.kind(X, Z) !== 1) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if ([1, 2, 3].every((k) => ground.wet(X + a * k, Z + b * k)) && [1, 2, 3].every((k) => ground.kind(X - a * k, Z - b * k) === 1)) spots.push([X, Z, a, b]); }
    for (let i = 0; i < 6; i++) { const [x, z, a, b] = spots[Math.floor((i + 0.5) * spots.length / 6)]; T.home(x - a * 1.1, z - b * 1.1, Math.atan2(-a, -b)); const d = h.add([x, z]); d.walker.yaw = player.yaw; d.mind.think = () => null; d.attack = () => null; T.step(0.2); player.setTouchMovement(-0.6, 0); T.step(0.03); hunt.attack(); const blow = hunt.arms.swinging; hunt.arms.release(); player.setTouchMovement(0, 0); let deep = 0; T.step(1.6, () => { if (d.doll) deep = Math.max(deep, 18 - d.doll.middleOfHips.y); }); out.push({ how: T.ends[0], blow, deep: +deep.toFixed(1), loot: d.loot }); } T.spots = spots; return out;`);
  want('a thrust off the quay is the end of it', quay.length === 6 && quay.filter((q) => q.how === 'canal' && q.deep > 0.8 && !q.loot).length >= 5, quay);

  // What is left of them: the phone, taken by walking over it, never more than three.
  const loot = await run<{ phones: number; says: string[]; line: string; left: number }>(`T.home(); T.says = []; hunt.taught.clear(); for (let i = 0; i < 5; i++) { const d = T.one(1.6); d.mind.think = () => null; d.attack = () => null; T.step(0.1); h.strike(d, 'head', [d.walker.x, d.y + 1.6, d.walker.z], [0, 0, 0.1], 300, 6, 'light'); T.step(1.2); const p = d.doll.middleOfHips; player.teleport(f.clone().set(p.x, f.y, p.z), player.yaw); T.step(0.2); } return { phones: hunt.phones, says: T.says, line: document.querySelector('.hunt-lures').textContent, left: h.all.filter((d) => d.loot).length };`);
  want('three phones and no more, and how to use them told once', loot.phones === 3 && loot.says.length === 1 && loot.line.includes('3') && loot.left === 2, loot);

  // A bullet that was not meant for Mira: down, and up again, on one's side as before.
  const friend = await run<{ down: boolean; up: number; stars: number }>(`T.home(); const { mira } = hunt; hunt.about = hunt.ally = true; h.want = 1; const s = Math.sin(player.yaw), c = Math.cos(player.yaw); mira.place(f.x - s * 5, f.z - c * 5); hunt.company = () => { mira.walker.stand(1 / 60); mira.update(1 / 60, true); }; hunt.aimKey = true; let down = false; for (let i = 0; i < 12 && !down; i++) { T.step(0.6, () => { player.yaw = 0.6; }); for (let k = 0; k < 5; k++) { const v = mira.person.bones.get('spine_02').getWorldPosition(f.clone()).sub(player.camera.position); player.yaw = Math.atan2(-v.x, -v.z); player.pitch = Math.atan2(v.y, Math.hypot(v.x, v.z)); T.step(1 / 30); } hunt.crowd.clear(); mira.person.bones.get('spine_02').getWorldPosition(hunt.arms.at); hunt.shoot(); down = mira.doll !== null; } hunt.aimKey = false; let up = 0; while (mira.helpless && up < 20) { __us.step(0.1, 60); mira.update(0.1, true); up += 0.1; } const out = { down, up: +up.toFixed(1), stars: hunt.wanted.stars }; delete hunt.company; hunt.about = hunt.ally = false; h.want = 0; return out;`);
  want('Mira, shot by mistake, gets up again', friend.down && friend.up < 15 && !friend.stars, friend);

  // A stretch of the night and its grade; and the same again, worse, keeps the best.
  const grade = await run<Array<string | null>>(`T.home(); localStorage.removeItem('over-goteborg:jakt-betyg'); const out = []; const n = (act, wave = 0) => hunt.stretch({ act, wave }); const read = () => { const e = document.querySelector('.hunt-grade'); return e.hidden ? null : e.textContent; }; n('brunn'); out.push(read()); T.step(2); n('station'); out.push(read()); n('answer'); n('brunn'); hunt.score.update(400); hunt.score.hurt(90); n('station'); out.push(read()); out.push(localStorage.getItem('over-goteborg:jakt-betyg')); hunt.score.clear(); return out;`);
  want('a grade when a stretch is done, and the best is kept', grade[0] === null && !!grade[1]?.startsWith('A') && !!grade[2]?.startsWith('D') && grade[2].includes('bäst A') && grade[3]!.includes('"brunn":"A"'), grade);

  await run(`T.home(); hunt.phones = 2; ['runner', 'plain', 'heavy', 'caller'].forEach((k, i) => { const d = T.one(5, k, (i - 1.5) * 1.3); d.mind.think = () => null; d.attack = () => null; d.walker.yaw = player.yaw; }); T.step(0.6);`);
  await snap('kinds', `{ const c = player.camera, s = Math.sin(player.yaw), k = Math.cos(player.yaw); hunt.debugCam = () => { c.position.set(f.x - s * 1.6, f.y + 1.5, f.z - k * 1.6); c.lookAt(f.x - s * 6, f.y + 1.05, f.z - k * 6); }; }`);
  await run(`T.home(); const c = T.one(7, 'caller'); T.one(20, 'plain', 3); T.one(22, 'plain', -3); c.mind.rouse([f.x, f.z], 0); let n = 0; while ((c.cry ?? 0) < 0.6 && n++ < 500) T.step(1 / 60);`);
  await snap('call', 'T.cam(3, 5, 1.5, 1.2)');
  await run(`T.home(); hunt.phones = 1; for (let i = 0; i < 4; i++) T.one(8 + i, 'plain', i - 1.5); const s = Math.sin(player.yaw), c = Math.cos(player.yaw); h.toss(f.clone().set(f.x - s * 7, 19, f.z - c * 7), f.clone().set(0, 0, 0)); T.step(4);`);
  await snap('ring');
  await run(`const [x, z, a, b] = T.spots[Math.floor(T.spots.length / 2)]; T.home(x - a * 1.1, z - b * 1.1, Math.atan2(-a, -b)); const d = h.add([x, z]); d.walker.yaw = player.yaw; d.mind.think = () => null; d.attack = () => null; T.step(0.2); player.setTouchMovement(-0.6, 0); T.step(0.03); hunt.attack(); hunt.arms.release(); player.setTouchMovement(0, 0); T.step(0.5);`);
  await snap('quay-0', 'T.cam(3.2, 1.6, 1.8, 0.4)');
  await run('let n = 0; while (!h.all[0]?.sunk && n++ < 90) T.step(1 / 60); T.step(0.16);');
  await snap('quay-1', 'T.cam(3.2, 1.6, 1.8, 0.4)');
  await run(`T.home(); hunt.phones = 3; hunt.night = null; hunt.panel.grade('A', '1:12 · 8 i skada · 78 % träff · bäst A'); hunt.panel.setGoal('Våg 2 · 5 kvar · rekord 3'); T.step(0.2); hunt.panel.setTask('Uppdrag: Locka 2 framför en spårvagn · 1/2'); hunt.panel.setTask = () => {};`);
  writeFileSync(`${OUT}/panel.jpg`, await page.screenshot({ type: 'jpeg', quality: 85 }));
} catch (err) { bad.push(String((err as Error).stack ?? err).slice(0, 900)); } finally { await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]); }
for (const b of bad) console.log('FAIL', b);
process.exit(bad.length ? 1 : 0);
