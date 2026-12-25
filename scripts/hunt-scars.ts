// What fights leave on people, and where sounds are heard from, in the hunt (`?jakt`), with `bun run dev` running:
// `bun scripts/hunt-scars.ts`. Fails if a blow leaves nothing, if one who limps slides on their feet, if a sound is not
// heard from its own side at once or a wall does not dull it, or if the page logs an error. Pictures in shots/hunt/scars/.

import { mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = 'shots/hunt/scars';
mkdirSync(OUT, { recursive: true });

const TOOLS = `(() => {
  const { hunt, player } = __us, f = player.feet, T = window.__scars = {};
  T.step = (s, each) => { for (let i = 0; i < s * 30; i++) { each?.(i); __us.step(1 / 30, 30); hunt.crowd?.clear(); } };
  T.home = () => { player.setTouchMovement(0, 0); player.teleport(f.clone().set(66, 18.35, -306), 0.6); hunt.body.health = 100; hunt.wanted.clear(); T.step(0.5); };
  T.put = (a, d) => { a.walker.x = f.x - Math.sin(player.yaw) * d; a.walker.z = f.z - Math.cos(player.yaw) * d; a.walker.speed = 0; };
  T.view = (a, far, high, turn, at) => { const c = player.camera; hunt.debugCam = () => { const r = a.person.root, y = r.rotation.y + turn; c.position.set(r.position.x + Math.sin(y) * far, r.position.y + high, r.position.z + Math.cos(y) * far); c.lookAt(r.position.x, r.position.y + at, r.position.z); c.fov = 38; c.near = 0.05; c.updateProjectionMatrix(); }; __us.step(1 / 60, 60); };
})()`;

const bad: string[] = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => bad.push(String((e as Error).stack ?? e).slice(0, 500)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) bad.push(m.text().slice(0, 600)); });
  await page.setViewport({ width: 900, height: 900 });
  await page.goto(`http://localhost:5180/?debug&jakt&clock=${process.env.CLOCK ?? '2026-12-22T17:10'}&weather=rain`, { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 1000));
  await page.click('#start');
  await page.waitForFunction('window.__us?.hunt?.crowd', { timeout: 30_000 });
  await page.addStyleTag({ content: '.hunt-side,.hunt-phone,.hud-status,.hunt-mute,.hud-help,.hud-keys,.hunt-card,.hud-say,.hunt-stars{visibility:hidden!important}' });
  await page.evaluate(TOOLS);
  await page.evaluate('__scars.home(); __scars.step(8)');
  const run = async <T>(js: string) => (await page.evaluate(`(async () => { const { hunt, player } = __us, T = __scars; ${js} })()`)) as T;
  const shot = async (name: string) => writeFileSync(`${OUT}/${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 85 }));
  const want = (name: string, ok: boolean, got: unknown) => { console.log(`${ok ? 'ok ' : 'BAD'} ${name}: ${JSON.stringify(got)}`); if (!ok) bad.push(name); };

  // The sound on, as a player has it: without it none of what plays is run at all. Headless, nothing reaches the speakers.
  await run(`hunt.stage.hud.resumeButton.click(); const h = hunt.hear.bind(hunt); T.ms = []; T.on = 0; hunt.hear = (o, d) => { const t = performance.now(); h(o, d); T.ms.push(performance.now() - t); if (o) T.on++; };`);

  // Three blows to the head from the front, by the game's own way, and some seconds for it to show.
  await run(`T.home(); const m = hunt.crowd.minds.find((o) => !o.actor.helpless && o.actor.person.who === 'man1') ?? hunt.crowd.minds.find((o) => !o.actor.helpless); T.m = m; const a = m.actor; a.fighter.left = 99; T.put(a, 1.3); m.rest = 999; a.walker.yaw = player.yaw; T.step(0.3); T.view(a, 0.75, 1.68, 0.25, 1.62);`);
  await shot('1-before');
  const clean = await run<number[]>(`return T.m.actor.person.scars.face.value.toArray();`);
  want('nobody is hurt before the first blow', clean.every((v) => v === 0), clean);
  const face = await run<{ eye: number; nose: number }>(`const a = T.m.actor, y = a.walker.yaw; for (const p of ['jab', 'cross', 'hook', 'hook', 'cross', 'jab', 'jab']) { a.stagger({ x: -Math.sin(y), z: -Math.cos(y) }, 0.4, true, p); a.walker.yaw = y; } T.step(12, () => { T.m.rest = 9; T.m.scared = 0; T.m.watch = null; a.fighter.calm(); a.walker.yaw = y; }); a.person.face.next = 9; T.view(a, 0.75, 1.68, 0.25, 1.62); const v = a.person.scars.face.value; return { eye: Math.max(v.x, v.y), nose: Math.max(v.z, v.w) };`);
  await shot('2-beaten');
  want('blows to the head are seen on the face', face.eye > 0.5 && face.nose > 0.3, face);

  // Down on the wet stone, and up again.
  const fell = await run<{ mud: number; side: number; limp: number; up: boolean }>(`const a = T.m.actor, y = a.walker.yaw; a.strike({ x: -Math.sin(y) * 7, y: 1.5, z: -Math.cos(y) * 7, damage: 30, low: true }, 3); let n = 0; while (n++ < 40 && a.helpless) T.step(0.5); T.step(0.5); const s = a.person.scars.cloth.value, side = Math.atan2(s.z, s.w); T.view(a, 2.6, 1.3, side + 0.3, 0.95); if (!hunt.sight(player.camera.position, a.person.root.position.clone().setY(19.3))) T.view(a, 1.6, 1.3, side, 0.95); return { mud: s.y, side: +side.toFixed(2), limp: a.person.scars.limp.much, up: !a.helpless };`);
  await shot('3-soiled');
  want('a fall leaves dirt, and a car a bad leg', fell.mud > 0.3 && fell.limp > 0.5 && fell.up, fell);

  // Walks on: the foot that is down stands where it is, as it does without the limp.
  const slide = `(much) => { const p = T.m.actor.person, r = p.root; p.scars.limp.much = much; let slid = 0, on = 0, prev = null, lean = 0; const v = r.position.clone(), V = 1.1; r.position.set(0, 0, 0); r.rotation.y = 0; for (let i = 0; i < 360; i++) { p.scars.limp.much = much; r.position.z += V / 60; p.update(1 / 60, V); r.updateMatrixWorld(true); const now = ['ball_l', 'ball_r'].map((n) => p.bones.get(n).getWorldPosition(r.position.clone())); lean = Math.max(lean, Math.abs(p.bones.get('head').getWorldPosition(r.position.clone()).x)); if (prev && i > 90) { const k = now[0].y < now[1].y ? 0 : 1; slid += Math.hypot(now[k].x - prev[k].x, now[k].z - prev[k].z); on++; } prev = now; } r.position.copy(v); return { slid: +(slid / on * 60).toFixed(3), lean: +lean.toFixed(3) }; }`;
  const feet = await run<{ sound: { slid: number; lean: number }; lame: { slid: number; lean: number } }>(`const go = ${slide}; return { sound: go(0), lame: go(1) };`);
  want('one who limps does not slide', feet.lame.slid < feet.sound.slid + 0.22 && feet.lame.lean > feet.sound.lean + 0.02, feet);

  // Heard: from the left, from the right, at once, and behind a wall; rendered by the browser as it would be played.
  const heard = await run<{ left: number[]; right: number[]; start: number; walled: number; open: number }>(`
    const { Ears } = await import('/src/game/city/hunt/ears.ts'), { noiseBurst } = await import('/src/game/sfx.ts');
    const hear = async (at, walled) => { const ctx = new OfflineAudioContext(2, 44100, 44100), out = { ctx, bus: ctx.destination, cabin: ctx.destination, voice: ctx.destination, music: ctx.destination, hush() {} }; const e = new Ears(); Object.assign(e.at, { x: 60, y: 20, z: -300, yaw: 0 }); const l = ctx.listener; l.positionX.value = 60; l.positionY.value = 20; l.positionZ.value = -300; l.forwardX.value = 0; l.forwardZ.value = -1; e.walled = () => walled; e.open(out); noiseBurst(out, e.from(out, { x: 60 + at[0], y: 20, z: -300 + at[1] }, 1, 4, 0), { frequency: 2500, q: 0.5, volume: 0.5, decay: 0.3 }); const b = await ctx.startRendering(); const rms = (c, from, to) => Math.sqrt(b.getChannelData(c).slice(from, to).reduce((s, v) => s + v * v, 0) / (to - from)); return { all: [rms(0, 0, 22050), rms(1, 0, 22050)], first: [rms(0, 0, 2205), rms(1, 0, 2205)] }; };
    const left = await hear([-5, 0], false), right = await hear([5, 0], false), wall = await hear([-5, 0], true);
    return { left: left.all, right: right.all, start: left.first[0] / left.first[1], walled: wall.all[0], open: left.all[0] };`);
  want('a sound comes from its own side, from its first moment', heard.left[0] > heard.left[1] * 1.6 && heard.right[1] > heard.right[0] * 1.6 && heard.start > 1.6, heard);
  want('a wall dulls it', heard.walled < heard.open * 0.35, [heard.walled, heard.open]);

  // A car that goes by from the left to the right is heard to, over the rain and not over everything; and falls silent with the game.
  const passes = await run<{ first: number; last: number; peak: number; far: number }>(`
    const { Ears } = await import('/src/game/city/hunt/ears.ts');
    const go = async (z, x0) => { const ctx = new OfflineAudioContext(2, 44100 * 4, 44100), out = { ctx, bus: ctx.destination, cabin: ctx.destination, voice: ctx.destination, music: ctx.destination, hush() {} }, e = new Ears(), of = {}; const l = ctx.listener; l.forwardX.value = 0; l.forwardZ.value = -1; e.open(out); const at = (t) => e.drive(out, [{ of, x: x0 + t * 8, y: 0, z, speed: 8, vx: 8, vz: 0, own: false, gives: 1 }], 4, 0.9); at(0); for (let t = 0.128; t < 3.9; t += 0.128) void ctx.suspend(t).then(() => { at(t); void ctx.resume(); }); const b = await ctx.startRendering(); return (c, a, o) => { const d = b.getChannelData(c).slice(a * 44100, o * 44100); return Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length); }; };
    const near = await go(-3, -16), off = await go(-60, -16);
    return { first: near(0, 0.3, 1) / near(1, 0.3, 1), last: near(0, 3, 3.8) / near(1, 3, 3.8), peak: near(0, 1.7, 2.3), far: off(0, 1.7, 2.3) };`);
  want('a car is heard to go by, and hardly from far off', passes.first > 1.3 && passes.last < 0.77 && passes.peak > 0.015 && passes.peak < 0.35 && passes.far < passes.peak * 0.3, passes);

  // Whoever has come may be met before the others are loaded: the game goes on without the people of the city.
  const before = await run<string>(`
    T.home(); const crowd = hunt.crowd, f = player.feet, d = hunt.horde.add([f.x + 0.5, f.z + 0.3]); hunt.crowd = null;
    try { T.step(0.5); hunt.arms.hasBar = true; hunt.attack(); hunt.arms.release(); T.step(1); return 'goes on'; } catch (e) { return String(e); } finally { hunt.crowd = crowd; hunt.arms.hasBar = false; hunt.horde.clear(); }`);
  want('who comes before the others are loaded does not stop the game', before === 'goes on', before);

  // Not a pixel without a number: one of them, and the glow makes a white patch of it. Round the crowbar, near and far.
  const holes = await run<{ frames: number; pixels: number; read: number }>(`
    const r = __us.renderer, set = r.setRenderTarget.bind(r); let target = null;
    r.setRenderTarget = (t, ...a) => { if (t && t.texture.type === 1016 && t.width > 300) target = t; return set(t, ...a); };
    T.home(); hunt.arms.hasBar = true; T.step(0.5); let frames = 0, pixels = 0, read = 0;
    const c = player.camera, f = player.feet;
    for (let i = 0; i < 180; i++) {
      const a = i * 0.7, d = 1.2 + (i % 12) * 0.6;
      hunt.debugCam = () => { c.position.set(f.x + Math.sin(a) * d, f.y + 0.9 + (i % 5) * 0.3, f.z + Math.cos(a) * d); c.lookAt(f.x, f.y + 0.7, f.z); };
      T.step(1 / 30);
      if (!target) continue;
      const w = Math.min(420, target.width), h = Math.min(420, target.height), px = new Uint16Array(w * h * 4);
      r.readRenderTargetPixels(target, (target.width - w) >> 1, (target.height - h) >> 1, w, h, px);
      read++; let n = 0; for (let k = 0; k < px.length; k++) if ((px[k] & 0x7c00) === 0x7c00) n++;
      if (n) { frames++; pixels += n; }
    }
    hunt.debugCam = null; r.setRenderTarget = set; hunt.arms.hasBar = false; return { frames, pixels, read };`);
  want('no pixel is without a number', holes.read > 100 && holes.pixels === 0, holes);

  // The streets themselves: some cars in earshot are behind houses and some are not, and those that drive are heard.
  const street = await run<{ cars: number; near: number; walled: number; runs: number[]; on: number; p95: number }>(`T.home(); hunt.debugCam = null; const c0 = hunt.traffic.cars[0], at = hunt.ground.at(hunt.ground.nearest(c0.x + 6, c0.z + 6, 20)); player.teleport(player.feet.clone().set(at[0], 18.35, at[1]), 0); let near = 0, walled = 0; let runs = [0, 0]; T.step(20, (i) => { const r = hunt.sounds.ears.running; if (r[1] > runs[1]) runs = r; if (i % 10) return; for (const c of hunt.traffic.cars) { const d = Math.hypot(c.x - player.feet.x, c.z - player.feet.z); if (d < 75) { near++; if (hunt.walled({ x: c.x, y: player.feet.y, z: c.z })) walled++; } } }); T.ms.sort((a, b) => a - b); return { cars: hunt.traffic.cars.length, near, walled, runs, on: T.on, p95: +T.ms[Math.floor(T.ms.length * 0.95)].toFixed(2) };`);
  want('some cars are behind the houses, and some are not', street.near > 0 && street.walled < street.near, street);
  want('those that drive are heard, and it costs next to nothing', street.on > 300 && street.runs[1] > 0 && street.p95 < 1.5, [street.runs, street.on, street.p95]);
} finally {
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]);
}
for (const b of bad) console.log('!!', b);
process.exit(bad.length ? 1 : 0);
