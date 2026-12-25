// What the player takes and what a car does, on the practice ground (`?jakt&labb`), with `bun run dev` running:
// `bun scripts/hunt-hurt.ts`. Killed by each thing that can, and back within two seconds of being told; a dressing; one
// thrown by a car at four speeds; one driven over; a car driven to pieces. Pictures in shots/hunt/hurt/.

import { mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = 'shots/hunt/hurt';
mkdirSync(OUT, { recursive: true });
const TOOLS = `(() => {
  const { hunt, player } = __us, f = player.feet, h = hunt.horde, T = window.__hurt = {};
  T.step = (s, each, rate = 60) => { for (let i = 0; i < Math.round(s * rate); i++) { hunt.crowd?.clear(); each?.(i); __us.step(1 / rate, rate); } };
  T.home = () => { hunt.story.deaths = 0; if (hunt.driving) hunt.getOut(); player.teleport(f.clone().set(66, 18.35, -306), 0.6); player.pitch = 0; hunt.body.health = 100; hunt.breath = 1; hunt.wanted.clear(); h.clear(); h.wait = 1e9; hunt.lab = false; hunt.checkpoint = { at: [66, -306], yaw: 0.6 }; hunt.traffic.cars.length = 0; hunt.traffic.most = 0; T.step(0.3); };
  T.car = (ahead, side = 0, turn = 0) => { const Car = T.Car, c = new Car(500 + Math.floor(Math.random() * 1e6), 3), y = player.yaw; Object.assign(c, { x: f.x - Math.sin(y) * ahead + Math.cos(y) * side, z: f.z - Math.cos(y) * ahead - Math.sin(y) * side, yaw: y + Math.PI + turn, parked: true }); c.stamp(); hunt.traffic.cars.push(c); return c; };
  T.one = (far) => { const d = h.add([f.x - Math.sin(player.yaw) * far, f.z - Math.cos(player.yaw) * far]); d.walker.yaw = player.yaw; d.mind.think = () => null; d.attack = () => null; return d; };
})()`;
const bad: string[] = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function all(name: string, width: number, height: number, phone: boolean): Promise<void> {
  const page = await (await browser.createBrowserContext()).newPage();
  page.on('pageerror', (e) => bad.push(`${name}: ${String((e as Error).stack ?? e).slice(0, 500)}`));
  await page.setViewport({ width, height, isMobile: phone, hasTouch: phone });
  await page.goto('http://localhost:5180/?debug&jakt&labb&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 1000));
  await page.click('#start');
  await page.waitForFunction('window.__us?.hunt?.horde && window.__us.hunt.crowd', { timeout: 40_000 });
  await page.evaluate(TOOLS);
  await page.evaluate("import('/src/game/city/hunt/traffic.ts').then((m) => { __hurt.Car = m.Car; })");
  const run = async <T>(js: string) => (await page.evaluate(`(async () => { const { hunt, player } = __us, h = hunt.horde, f = player.feet, T = __hurt; ${js} })()`)) as T;
  const shot = async (n: string) => { writeFileSync(`${OUT}/${name}-${n}.jpg`, await page.screenshot({ type: 'jpeg', quality: 82 })); };
  const want = (n: string, ok: boolean, got: unknown) => { console.log(`${ok ? 'ok ' : 'BAD'} ${name}: ${n}: ${JSON.stringify(got)}`); if (!ok) bad.push(`${name}: ${n}`); };

  // Each thing that kills, by the way it does it in the game.
  const ways: Record<string, string> = {
    bite: `hunt.body.health = 9; const d = T.one(0.9); d.attack = Object.getPrototypeOf(d).attack; hunt.grabbed(d); for (let i = 0; i < 200 && !hunt.body.down; i++) T.step(0.02);`,
    fist: `hunt.body.health = 5; const d = T.one(0.8); hunt.hurtBy(d);`,
    car: `hunt.body.health = 60; const c = T.car(-9); hunt.traffic.update = () => {}; for (let i = 0; i < 200 && !hunt.body.down; i++) { c.speed = 12; c.x -= Math.sin(player.yaw) * 0.2; c.z -= Math.cos(player.yaw) * 0.2; c.stamp(); T.step(1 / 60); } delete hunt.traffic.update;`,
    tram: `hunt.body.health = 100; hunt.tram({ tram: { state: { speed: 13 } }, section: { x: f.x, z: f.z, dx: 1, dz: 0, hl: 6, hw: 1.3 } });`,
    // Off the scooter: in a car no crash kills, since 25 December.
    crash: `hunt.body.health = 20; hunt.tumble({ x: 0, z: -1 }, 11);`,
  };
  const said: Record<string, string> = { bite: 'Biten av de döda', fist: 'Nedslagen', car: 'Påkörd av en bil', tram: 'Påkörd av spårvagnen', crash: 'Du krockade' };
  for (const [why, js] of Object.entries(ways)) {
    await run(`T.home(); ${js}`);
    // From being told to being on one's feet, by the clock on the wall: the game runs by itself meanwhile.
    const got = await run<{ told: string; back: number; health: number }>(`
      const on = () => document.querySelector('.hunt-dead').classList.contains('is-on'); let t0 = 0, told = '', back = -1; const from = performance.now();
      while (performance.now() - from < 9000) { await new Promise((r) => requestAnimationFrame(r)); if (!t0 && on()) { t0 = performance.now(); told = document.querySelector('.hunt-dead p').textContent; } if (t0 && !on() && player.enabled && !hunt.body.down) { back = (performance.now() - t0) / 1000; break; } }
      return { told, back, health: hunt.body.health };`);
    want(`killed: ${why}`, got.told === said[why] && got.back > 0.3 && got.back <= 2.3 && got.health > 60, got);
  }
  await run('T.home(); hunt.body.health = 3; T.step(0.1); hunt.hurtBy(T.one(0.8)); T.step(0.1);');
  await page.waitForFunction("document.querySelector('.hunt-dead').classList.contains('is-on')", { timeout: 5000 });
  await new Promise((r) => setTimeout(r, 300));
  await shot('1-dead');
  await page.waitForFunction('!__us.hunt.body.down && __us.player.enabled', { timeout: 9000 });

  // Healing: by oneself to forty, no further; a dressing the rest.
  const heal = await run<number[]>(`T.home(); hunt.body.health = 12; T.step(40, null, 20); const self = hunt.body.health; hunt.aid.put(f.x + 0.3, f.z); T.step(0.2); return [self, hunt.body.health];`);
  want('heals to 40 alone, and by a dressing after', heal[0] === 40 && heal[1] === 85, heal);
  await run(`T.home(); hunt.body.health = 24; hunt.breath = 0.4; hunt.aid.put(f.x - Math.sin(player.yaw) * 2.6, f.z - Math.cos(player.yaw) * 2.6); T.step(0.1);`);
  await shot('2-low');

  // In a car: at full speed into a wall, over and over, hardly alive to begin with; and before a tram.
  const belted = await run<{ first: number; life: number; once: number; low: number; down: boolean; at: string }>(`T.home(); const c = T.car(1.8, 2); T.step(0.1); hunt.near = c; hunt.use();
    const hit = () => { hunt.driving.crash = 22; T.step(0.05); }; hit(); const first = hunt.body.health, life = c.wear.life; hunt.body.health = 27; for (let i = 0; i < 10; i++) { hit(); T.step(0.2); } return { first, life, once: c.wear.life, low: hunt.body.health, down: !!hunt.body.down, at: hunt.driving ? 'car' : 'out' };`);
  want('a crash is the car\'s to take: the driver is shaken, never killed', belted.first > 75 && belted.first < 100 && belted.life > 20 && belted.life < 60 && belted.once === 0 && belted.low >= 20 && !belted.down && belted.at === 'car', belted);
  const rammed = await run<{ health: number; life: number; down: boolean; moved: number }>(`T.home(); const c = T.car(1.8, 2); T.step(0.1); hunt.near = c; hunt.use(); hunt.body.health = 60; const x = f.x, z = f.z; for (let i = 0; i < 20; i++) { hunt.tram({ tram: { state: { speed: 13 } }, section: { x: x + 0.4, z, dx: 0, dz: 1, hl: 6, hw: 1.3 } }); T.step(1 / 30); } return { health: hunt.body.health, life: c.wear.life, down: !!hunt.body.down, moved: Math.abs(f.x - x) };`);
  want('a tram shoves the car aside, and hits it once', !rammed.down && rammed.health > 50 && rammed.life > 40 && rammed.life < 60 && rammed.moved > 1, rammed);

  // Driven over, by one's own car: the wheels are felt, it leaves blood behind, and that is the end of them.
  const over = await run<{ rolls: number; dead: boolean; blood: number; tracks: boolean; killed: number }>(`T.home(); const d = T.one(9), c = T.car(1.8, 2); T.step(0.1); d.fall({ x: 0, y: 0.1, z: 0.4, damage: 0, low: false }); d.lies = 60; T.step(2.2); hunt.near = c; hunt.use(); const y = player.yaw;
    const p = d.doll.middleOfHips; player.teleport(f.clone().set(p.x + Math.sin(y) * 7 + Math.cos(y) * 0.8, f.y, p.z + Math.cos(y) * 7 - Math.sin(y) * 0.8), y); let rolls = 0, tracks = false; const was = c.wear.over.bind(c.wear); c.wear.over = (...a) => { rolls++; was(...a); };
    T.step(1.6, () => { hunt.driving.speed = 9; tracks ||= c.wear.tracks > 0; }); window.c = c; return { rolls, dead: d.dead, blood: c.wear.blood, tracks, killed: h.killed };`);
  want('driven over', over.rolls >= 1 && over.dead && over.tracks, over);
  await shot('3-over');

  // Into a wall of cars, until it goes no further.
  const wreck = await run<{ hits: number; dead: boolean; smokes: boolean; offer: string; far: number }>(`T.home(); const c = T.car(1.8, 2); T.step(0.1); hunt.near = c; hunt.use(); let hits = 0; while (!c.wear.dead && hits < 30) { hunt.body.health = 100; hunt.driving.speed = 9; hunt.driving.crash = 9; T.step(0.1); hits++; } const at = [f.x, f.z]; player.setTouchMovement(1, 0); hunt.driving.speed = 0; T.step(2); player.setTouchMovement(0, 0); window.c = c; return { hits, dead: c.wear.dead, smokes: c.wear.smokes, offer: hunt.offer, far: Math.hypot(f.x - at[0], f.z - at[1]) };`);
  want('a car driven to pieces stands', wreck.dead && wreck.smokes && wreck.hits >= 2 && wreck.far < 0.5 && /motorn/i.test(wreck.offer), wreck);
  const off = await run<string | null>('hunt.use(); T.step(0.4); return hunt.offer;');
  want('and is not to be taken again', !/bilen/.test(off ?? ''), off);
  await run('c.wear.blood = 1; T.step(1); const cam = player.camera, s = Math.sin(c.yaw), k = Math.cos(c.yaw); hunt.debugCam = () => { cam.position.set(c.x + s * 4.6 + k * 2.4, f.y + 1.75, c.z + k * 4.6 - s * 2.4); cam.lookAt(c.x + s * 0.8, f.y + 0.6, c.z + k * 0.8); }; T.step(0.05);');
  await shot('4-wreck');
  await run('hunt.debugCam = null;');
}
try { await Promise.all([all('desktop', 1280, 720, false), all('phone', 390, 844, true)]); } catch (err) { bad.push(String((err as Error).stack ?? err).slice(0, 900)); } finally { await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]); }
for (const b of bad) console.log('FAIL', b);
process.exit(bad.length ? 1 : 0);
