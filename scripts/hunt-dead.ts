// The crowbar, the pistol and a car against those who answered the phone, on the practice ground (`?jakt&labb`), with
// `bun run dev` running: `bun scripts/hunt-dead.ts`. Fails if a blow goes through someone, if what is struck is not
// what gives, if nothing comes of it, or if the page logs an error. Pictures in shots/hunt/dead/.

import { mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = 'shots/hunt/dead';
mkdirSync(OUT, { recursive: true });

const TOOLS = `(() => {
  const { hunt, player } = __us, f = player.feet, h = hunt.horde;
  const T = window.__dead = {};
  T.step = (s, each, rate = 60) => { for (let i = 0; i < Math.round(s * rate); i++) { hunt.crowd?.clear(); each?.(i); __us.step(1 / rate, rate); } };
  T.face = (d) => { player.yaw = Math.atan2(-(d.walker.x - f.x), -(d.walker.z - f.z)); };
  T.home = () => { hunt.aimKey = hunt.guardKey = false; hunt.arms.stop(); player.setTouchMovement(0, 0); player.teleport(f.clone().set(66, 18.35, -306), 0.6); player.pitch = 0; hunt.body.health = 100; hunt.breath = 1; hunt.wanted.clear(); h.clear(); h.wait = 1e9; hunt.lab = false; T.step(0.3); };
  // One of them, so far ahead, looking this way; as it stands unless let go.
  T.one = (far, still = true) => { const d = h.add([f.x - Math.sin(player.yaw) * far, f.z - Math.cos(player.yaw) * far]); d.walker.yaw = player.yaw; if (still) d.mind.think = () => null; if (still) d.attack = () => null; T.step(0.2); return d; };
  T.blow = (heavy, each) => { hunt.attack(); T.step(heavy ? 0.45 : 0.02, each); hunt.arms.release(); T.step(heavy ? 0.7 : 0.62, each); };
  T.state = (d) => ({ dead: d.dead, down: !!d.doll, gone: [...d.wounds.gone], crawls: d.wounds.crawls, balance: +d.balance.left.toFixed(2), head: Math.round(d.wounds.left.get('head')) });
  T.cam = (side = 2.5, ahead = 0.8, high = 1.4, at = 1.05) => { const c = player.camera, y = player.yaw, x = f.x - Math.sin(y) * ahead, z = f.z - Math.cos(y) * ahead; hunt.debugCam = () => { c.position.set(x + Math.cos(y) * side, f.y + high, z - Math.sin(y) * side); c.lookAt(x, f.y + at, z); }; };
})()`;

const bad: string[] = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => bad.push(String((e as Error).stack ?? e).slice(0, 500)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) bad.push(m.text().slice(0, 400)); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto('http://localhost:5180/?debug&jakt&labb&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 1000));
  await page.click('#start');
  await page.waitForFunction('window.__us?.hunt?.horde && window.__us.hunt.crowd', { timeout: 40_000 });
  await page.evaluate(TOOLS);
  await page.evaluate("import('/src/game/city/hunt/wear.ts').then((m) => { __dead.Wear = m.Wear; })");
  const run = async <T>(js: string) => (await page.evaluate(`(() => { const { hunt, player } = __us, h = hunt.horde, f = player.feet, T = __dead; ${js} })()`)) as T;
  const shot = async (name: string, cam = 'T.cam()') => { await run(`${cam}; __us.step(1 / 240, 60)`); writeFileSync(`${OUT}/${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 82 })); await run('hunt.debugCam = null'); };
  const want = (name: string, ok: boolean, got: unknown) => { console.log(`${ok ? 'ok ' : 'BAD'} ${name}: ${JSON.stringify(got)}`); if (!ok) bad.push(name); };
  type State = { dead: boolean; down: boolean; gone: string[]; crawls: boolean; balance: number; head: number };

  // Standing before one, at rest and all through a blow.
  await run(`T.home(); window.d = T.one(1.15); T.step(0.6);`);
  await shot('01-ready');
  await run(`hunt.attack(); T.step(0.12); hunt.arms.release();`);
  await shot('02-wind');
  for (let i = 0; i < 4; i++) { await run('T.step(0.05)'); await shot(`03-cut-${i}`); }
  await run('T.step(0.5)');
  const one = await run<State>('return T.state(d)');
  want('a light blow at the head counts and does not kill', !one.dead && one.head < 100 && one.head > 20, one);
  const more = await run<State & { n: number }>(`let n = 1; while (!d.dead && n < 6) { T.face(d); T.blow(false); n++; } return { ...T.state(d), n };`);
  await run('T.step(1.2)');
  await shot('04-killed', 'T.cam(3, 1.4, 1.7, 0.3)');
  want('two to four light blows kill', more.dead && more.n <= 4 && !more.gone.includes('head'), more);

  await run(`T.home(); window.d = T.one(1.15); hunt.attack(); T.step(0.45);`);
  await shot('05-heavy-held');
  await run('hunt.arms.release(); T.step(0.17)');
  await shot('06-heavy-cut');
  await run('T.step(0.25)');
  await shot('07-heavy-after', 'T.cam(3, 1.4, 1.5, 0.8)');
  const heavy = await run<State>('T.step(1.2); return T.state(d)');
  await shot('08-heavy-end', 'T.cam(3, 1.6, 1.7, 0.2)');
  const heavies = await run<{ killed: number; heads: number; of: number }>(`let killed = 0, heads = 0; for (let i = 0; i < 12; i++) { T.home(); const d = T.one(0.9 + (i % 6) * 0.1); T.face(d); T.blow(true); if (d.dead) killed++; if (d.wounds.gone.has('head')) heads++; } return { killed, heads, of: 12 };`);
  want('a heavy one mostly kills, and often takes the head', heavies.killed >= 8 && heavies.heads >= 4, { heavies, heavy });

  // Nobody is ever stood inside, or gone through: the bar stops in every one of twenty swings that are near enough.
  const swings = await run<{ met: number; of: number; parts: string[] }>(`let met = 0; const parts = []; for (let i = 0; i < 20; i++) { T.home(); const d = T.one(0.85 + (i % 5) * 0.12); const was = h.strike.bind(h); let hit = 0; h.strike = (...a) => { hit++; parts.push(a[1]); return was(...a); }; T.face(d); T.blow(i % 3 === 0); h.strike = was; if (hit) met++; } return { met, of: 20, parts };`);
  want('every blow within reach takes', swings.met === swings.of, swings);
  const wide = await run<number>(`T.home(); T.one(2.6); let hit = 0; const was = h.strike.bind(h); h.strike = (...a) => { hit++; return was(...a); }; T.blow(false); h.strike = was; return hit;`);
  want('and none beyond it', wide === 0, wide);

  // Low: a shin goes, and it comes on its arms.
  const low = await run<State & { n: number }>(`T.home(); window.d = T.one(1.05); let n = 0; while (!d.wounds.crawls && n < 7) { player.pitch = -0.7; T.face(d); T.blow(false); n++; } return { ...T.state(d), n };`);
  want('blows at the legs bring it down', low.crawls && low.head > 60, low);
  await run(`T.home(); window.d = T.one(4.6, false); h.strike(d, 'calf_l', [d.walker.x, f.y + 0.3, d.walker.z], [1, 0, 0], 90, 30, 'shot'); T.step(0.3);`);
  await shot('09-shin', 'T.cam(3, 2.4, 1.4, 0.4)');
  const crawl = await run<{ prone: number; went: number; down: boolean }>(`T.step(3.6); const x = d.walker.x, z = d.walker.z; T.step(1.5); return { prone: d.person.prone, down: !!d.doll, went: Math.hypot(d.walker.x - x, d.walker.z - z) };`);
  await shot('10-crawl', 'T.cam(2.4, 1.4, 0.9, 0.35)');
  want('then it crawls', crawl.prone === 1 && !crawl.down && crawl.went > 0.3, crawl);

  // An arm.
  const arm = await run<State>(`T.home(); window.d = T.one(1.2); const e = d.person.bones.get('lowerarm_l').getWorldPosition(f.clone()); h.strike(d, 'lowerarm_l', [e.x, e.y, e.z], [1, 0.1, 0], 72, 20, 'shot'); T.step(0.16); return T.state(d);`);
  await shot('11-arm', 'T.cam(1.8, 1.2, 1.5, 1.1)');
  want('an arm comes off', arm.gone[0] === 'lowerarm_l' && !arm.dead, arm);

  // They come: standing, walking, rushing, reaching.
  await run(`T.home(); window.all = [3, 4.2, 5.5].map((far, i) => { player.yaw = 0.6 + (i - 1) * 0.3; const d = T.one(far, false); d.mind.mood = 'hunts'; return d; }); player.yaw = 0.6; T.step(0.9);`);
  await shot('12-come', `(() => { const c = player.camera, y = 0.6; hunt.debugCam = () => { c.position.set(f.x + Math.cos(y) * 0.5, f.y + 1.5, f.z - Math.sin(y) * 0.5); c.lookAt(f.x - Math.sin(y) * 4, f.y + 1, f.z - Math.cos(y) * 4); }; })()`);
  const grab = await run<{ held: number; after: number; health: number; loose: boolean }>(`let n = 0; while (!hunt.hands.size && n++ < 400) T.step(1 / 60); const held = hunt.hands.size; T.step(0.3); const after = n / 60; window.__held = true; return { held, after, health: hunt.body.health, loose: false };`);
  await shot('13-held', 'T.cam(2.2, 0.4, 1.5, 1.1)');
  want('they get hold', grab.held > 0, grab);
  const loose = await run<{ left: number; down: boolean }>(`for (let i = 0; i < 14 && hunt.hands.size; i++) { hunt.attack(); T.step(0.13); } return { left: hunt.hands.size, down: !!hunt.body.down };`);
  await shot('14-loose', 'T.cam(2.4, 0.6, 1.5, 1.1)');
  want('and can be torn loose from', loose.left === 0 && !loose.down, loose);

  // The pistol.
  const gun = await run<{ aim: number; ammo: number } & State>(`T.home(); window.d = T.one(6); player.yaw = 0.6; T.face(d); hunt.aimKey = true; T.step(0.5); const c = player.camera, head = d.person.bones.get('head').getWorldPosition(f.clone()); head.y += 0.06; for (let i = 0; i < 30; i++) { const v = head.clone().sub(c.position); player.yaw = Math.atan2(-v.x, -v.z); player.pitch = Math.atan2(v.y, Math.hypot(v.x, v.z)); T.step(1 / 60); } return { aim: hunt.arms.aim, ammo: hunt.arms.gun.loaded, ...T.state(d) };`);
  await page.evaluate('__us.step(1/240, 60)');
  writeFileSync(`${OUT}/15-aim.jpg`, await page.screenshot({ type: 'jpeg', quality: 82 }));
  await shot('16-aim-side', 'T.cam(1.8, 0.4, 1.6, 1.35)');
  const fired = await run<{ ammo: number } & State>(`hunt.shoot(); __us.step(1 / 60, 60); return { ammo: hunt.arms.gun.loaded, ...T.state(d) };`);
  writeFileSync(`${OUT}/17-shot.jpg`, await page.screenshot({ type: 'jpeg', quality: 82 }));
  want('a shot at the head kills', gun.aim > 0.9 && fired.dead && fired.ammo === gun.ammo - 1, { gun, fired });
  await run('T.step(1)');
  writeFileSync(`${OUT}/18-shot-after.jpg`, await page.screenshot({ type: 'jpeg', quality: 82 }));

  // A car into three of them, at town speed.
  const car = await run<{ dead: number; down: number; high: number }>(`T.home(); const ds = [6, 6.8, 7.7].map((x, i) => { const d = T.one(x); d.walker.x += (i - 1) * 0.5; return d; }); window.ds = ds; const c = { foot: { x: f.x - Math.sin(0.6) * 2.5, z: f.z - Math.cos(0.6) * 2.5, dx: -Math.sin(0.6), dz: -Math.cos(0.6), hl: 2.2, hw: 0.9 }, speed: 9, wear: new T.Wear() }; const u = h.update.bind(h), bx = h.yard.around.boxes; h.update = (a, b, p, cars, ...r) => u(a, b, p, [...cars, c], ...r); h.yard.around.boxes = () => [...bx(), { ...c.foot, car: true }]; let high = 0; T.step(0.9, () => { c.foot.x += c.foot.dx * 9 / 60; c.foot.z += c.foot.dz * 9 / 60; for (const d of ds) if (d.doll) high = Math.max(high, d.doll.middleOfHips.y - f.y); }); h.update = u; h.yard.around.boxes = bx; return { dead: ds.filter((d) => d.dead).length, down: ds.filter((d) => d.doll).length, high };`);
  await shot('19-car', 'T.cam(5, 7, 2.2, 0.4)');
  want('a car takes them down', car.down === 3 && car.dead >= 2 && car.high > 1.1, car);

  // How much it asks of the frame, all of them about.
  const load = await run<{ ms: number; n: number }>(`T.home(); for (let i = 0; i < h.most; i++) { player.yaw = i * 0.45; T.one(4 + (i % 4), false); } player.yaw = 0.6; const t = performance.now(); let n = 0; for (; n < 120; n++) h.update(1 / 60, 1 / 60, { feet: f, up: true, sneaking: false, held: false }, [], [], false, player.camera); return { ms: (performance.now() - t) / n, n: h.all.length };`);
  want('all of them in under 4 ms', load.ms < 4, load);
} finally {
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]);
}
for (const b of bad) console.log('!!', b);
process.exit(bad.length ? 1 : 0);
