// What becomes of those one fights in the street (`?jakt`), with `bun run dev` running: `bun scripts/hunt-folk.ts`.
// Whoever is beaten down stays down and nobody comes in their place, the police too; whoever is only knocked over gets
// up, and many of them angry; whoever rings can be reached in time; and a tram one rides gets somewhere. From what
// someone who played it found, 25 December 2026.

import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const only = process.argv[2];
let bad = 0;
const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
const want = (what: string, ok: boolean, seen: unknown) => { if (!ok) bad++; console.log(`${ok ? 'ok ' : 'BAD'} ${what}: ${JSON.stringify(seen)}`); };
const TOOLS = `(() => { const { hunt, player } = __us, f = player.feet, crowd = hunt.crowd;
  window.__most = hunt.traffic.most; window.__kerbs = hunt.traffic.kerbs; hunt.traffic.most = hunt.traffic.kerbs = 0; hunt.traffic.cars.length = 0; hunt.about = false;
  window.T = { f, crowd };
  T.step = (s, each) => { let i = 0; for (; i < s * 30; i++) { if (each?.(i) === false) break; hunt.body.health = 100; __us.step(1 / 30, 30); } return i / 30; };
  T.home = () => { player.setTouchMovement(0, 0); player.setTouchRunning(false); player.teleport(f.clone().set(66, 18.35, -306), 0.6); hunt.wanted.clear(); hunt.quiet(); T.step(0.4); };
  T.put = (a, ahead, side = 0) => { const y = player.yaw; a.walker.place(f.x - Math.sin(y) * ahead + Math.cos(y) * side, f.z - Math.cos(y) * ahead - Math.sin(y) * side); };
  T.face = (a) => { player.yaw = Math.atan2(-(a.walker.x - f.x), -(a.walker.z - f.z)); hunt.me.root.rotation.y = player.yaw + Math.PI; };
  T.fell = (a) => { for (let i = 0; i < 20 && !a.doll; i++) { a.reels = 0; hunt.counter = 1; T.put(a, 1); T.face(a); hunt.land(); } return !!a.doll; };
  T.up = () => crowd.minds.filter((m) => !m.actor.helpless);
})()`;
const SCENES: Record<string, (run: <R>(js: string) => Promise<R>) => Promise<void>> = {
  async down(run) {
    const r = await run<{ felled: number; still: number; came: number; all: number }>(`T.home(); T.step(10); const n = crowd.minds.length, was = new Set(crowd.minds.map((m) => m.actor)); const hit = T.up().slice(0, 4).map((m) => m.actor); let felled = 0; for (const a of hit) if (T.fell(a)) felled++;
      hunt.wanted.clear(); hunt.quiet(); player.yaw += 2.6; T.step(70, () => { crowd.clear(); }); return { felled, still: hit.filter((a) => a.doll && crowd.minds.some((m) => m.actor === a)).length, came: crowd.minds.filter((m) => !was.has(m.actor)).length, all: crowd.minds.length, n };`);
    want('beaten down they stay there, looked at or not, and nobody comes in their place', r.felled === 4 && r.still === 4 && r.all - r.felled <= 5, r);
    const law = await run<{ felled: number; up: number; faces: number }>(`T.home(); const faces = new Set(); hunt.wanted.heat = 3; T.step(20, () => { hunt.wanted.unseen = 0; hunt.cuffs = null; return crowd.police.length < 2; }); let felled = 0; for (const a of [...crowd.police]) { faces.add(a); if (T.fell(a)) felled++; } hunt.wanted.heat = 3;
      player.yaw += 2.6; T.step(45, () => { hunt.wanted.heat = 3; hunt.wanted.unseen = 0; for (const a of crowd.police) faces.add(a); }); return { felled, up: crowd.police.filter((a) => !a.helpless).length, faces: faces.size };`);
    want('two officers beaten down: no third for the same two stars', law.felled === 2 && law.up === 0 && law.faces === 2, law);
    const more = await run<{ faces: number }>(`T.home(); T.step(2); hunt.wanted.heat = 1; let fresh = 0; T.step(20, () => { hunt.wanted.unseen = 0; hunt.wanted.heat = 1; hunt.cuffs = null; fresh = crowd.police.filter((a) => !a.helpless).length; return fresh < 1; }); return { faces: fresh };`);
    want('but another time there are others to send', more.faces === 1, more);
  },
  async anger(run) {
    const r = await run<{ n: number; angry: number; struck: number }>(`T.home(); let n = 0, angry = 0, struck = 0; const hurt = hunt.hurtBy.bind(hunt); hunt.hurtBy = (a) => { struck++; hurt(a); };
      for (let i = 0; i < 14; i++) { const m = T.up()[0]; if (!m) { T.step(3); continue; } const a = m.actor; m.scared = 0; a.fighter.calm(); T.put(a, 1.4); T.step(0.07); T.face(a); a.strike({ x: -Math.sin(player.yaw) * 3, y: 0.9, z: -Math.cos(player.yaw) * 3, damage: 0, low: false }, 2.5); n++; T.step(9, () => { crowd.clear(); return a.helpless; }); T.step(0.2); if (a.fighter.angry > 0) { angry++; T.step(3, () => { crowd.clear(); T.face(a); }); } a.fighter.calm(); T.put(a, 40); }
      hunt.hurtBy = hurt; return { n, angry, struck };`);
    want('knocked over, many get up and come for it, and strike', r.n >= 10 && r.angry >= r.n * 0.35 && r.angry < r.n && r.struck >= 3, r);
    const back = await run<{ n: number; hit: number }>(`let n = 0, hit = 0; const hurt = hunt.hurtBy.bind(hunt); for (let i = 0; i < 30; i++) { T.home(); const m = T.up()[0]; if (!m) { T.step(3); continue; } const a = m.actor; a.fighter.left = a.fighter.grit; a.fighter.calm(); m.scared = 0; T.put(a, 1); n++; let got = false; hunt.hurtBy = (b) => { got ||= b === a; hurt(b); };
      // Blow after blow, as fast as the hands go.
      T.step(7, (k) => { crowd.clear(); T.face(a); if (k % 14 === 0 && a.distance(f) < 1.7) hunt.land(); return !got && !a.doll; }); if (got) hit++; hunt.hurtBy = hurt; if (a.doll) { crowd.minds.splice(crowd.minds.indexOf(m), 1); a.remove(); T.step(2); } else { a.fighter.calm(); T.put(a, 40); } } return { n, hit };`);
    want('and whoever is beaten on often gets a blow in first', back.n >= 20 && back.hit >= back.n * 0.35, back);
  },
  async call(run) {
    const reach = (away: number) => run<{ rang: boolean; told: boolean; took: number; near: number }>(`T.home(); T.step(4); const m = T.up()[0]; for (const o of crowd.minds) if (o !== m) { T.put(o.actor, -60); o.rest = 20; } const w = m.actor.walker; let at = null; for (let k = 0; k < 24 && !at; k++) { const y = k * 0.2618, x = f.x - Math.sin(y) * ${away}, z = f.z - Math.cos(y) * ${away}; if (hunt.ground.open(x, z) && (hunt.ground.path(f.x, f.z, x, z, 1) ?? []).length) { w.place(x, z); at = [x, z]; } } m.scared = 0; m.rest = 0; m.watch = null; hunt.witness.tell(m.actor, 'hit'); let rang = false, near = 99, way = [], tick = 0;
      // Five seconds to see who it is and turn round, and then after them.
      const took = T.step(30, (i) => { rang ||= hunt.witness.time > 0; near = Math.min(near, m.actor.distance(f)); if (i > 150) { if (i % 10 === 0) way = hunt.ground.path(f.x, f.z, w.x, w.z, 1) ?? []; while (way.length > 1 && Math.hypot(way[0][0] - f.x, way[0][1] - f.z) < 0.9) way.shift(); const n = way[0] ?? [w.x, w.z]; player.yaw = Math.atan2(-(n[0] - f.x), -(n[1] - f.z)); player.setTouchRunning(true); player.setTouchMovement(1, 0); } return !!hunt.witness.who; });
      player.setTouchMovement(0, 0); player.setTouchRunning(false); return { rang, told: hunt.wanted.stars > 0, took: +took.toFixed(1), near: +near.toFixed(1), at };`);
    const got = []; for (const d of [8, 14, 22]) got.push(await reach(d));
    want('whoever rings can be reached before they are through, from 8, 14 and 22 meters', got.every((g) => g.rang && !g.told), got);
    const left = await run<{ stars: number; took: number }>(`T.home(); const m = T.up()[0]; T.put(m.actor, 14); hunt.witness.tell(m.actor, 'hit'); const took = T.step(40, () => !hunt.wanted.stars); return { stars: hunt.wanted.stars, took };`);
    want('left alone they get through', left.stars === 1 && left.took > 10 && left.took < 25, left);
  },
  async canal(run) {
    const r = await run<{ places: number; tries: number; wet: number; over: number; back: number }>(`const g = hunt.ground, quays = []; for (let x = 150; x < 760 && quays.length < 9; x += 1) for (const z0 of [-372, -384, -400]) for (let z = z0; z > z0 - 10; z--) { if (quays.some((q) => Math.hypot(q[0] - x, q[1] - z) < 55)) continue; for (const [dx, dz] of [[0, 1], [0, -1], [1, 0]]) if (g.wet(x, z) && g.wet(x - dx * 3, z - dz * 3) && g.open(x + dx * 2, z + dz * 2) && g.open(x + dx * 6, z + dz * 6)) { quays.push([x, z, dx, dz]); break; } }
      let tries = 0, wet = 0, over = 0, back = 0; const go = (n, side, lift) => { for (let i = 0; i < n; i++) { player.setTouchRunning(true); player.setTouchMovement(1, side); if (lift && i % 12 === 6) player.jump(); __us.step(1 / 30, 30); if (g.wet(f.x, f.z)) wet++; if (f.y < 17.5) over++; } };
      for (const [x, z, dx, dz] of quays) for (const [far, side] of [[3, 0], [4.5, 0.4], [3.6, -0.4]]) { player.teleport(f.clone().set(x + dx * far, 18.35, z + dz * far), Math.atan2(dx, dz)); __us.step(0.6, 30); tries++; go(100, side, true); player.setTouchMovement(0, 0); const at = [f.x, f.z]; player.yaw = Math.atan2(dx, dz) + Math.PI; go(20, 0, false); if (Math.hypot(f.x - at[0], f.z - at[1]) > 1) back++; }
      player.setTouchMovement(0, 0); player.setTouchRunning(false); return { places: quays.length, tries, wet, over, back };`);
    want('run at the canal and jump: nobody gets in, or stuck at the edge', r.places >= 6 && r.wet === 0 && r.over === 0 && r.back >= r.tries * 0.85, r);
    const car = await run<{ in: boolean; wet: number; fast: number }>(`const g = hunt.ground, x = 262; let z = -355; while (!g.wet(x, z)) z--; hunt.traffic.most = 6; player.teleport(f.clone().set(x, 18.35, z + 14), 0); T.step(12); const c = hunt.traffic.cars[0]; if (!c) return { in: false, wet: -1, fast: 0 }; c.x = x + 1.6; c.z = z + 14; c.yaw = Math.PI; c.speed = 0; c.parked = true; hunt.near = c; hunt.use(); T.step(0.1); const out = []; let wet = 0, fast = 0; for (let i = 0; i < 150; i++) { if (hunt.driving) hunt.driving.heading = 0; player.setTouchMovement(1, 0); __us.step(1 / 30, 30); fast = Math.max(fast, Math.abs(hunt.driving?.speed ?? 0)); if (i % 40 === 0) out.push([+(f.z - z).toFixed(1), +(hunt.driving?.speed ?? 0).toFixed(1)]); if (g.wet(f.x, f.z)) wet++; } player.setTouchMovement(0, 0); return { in: !!hunt.driving, wet, fast, out };`);
    want('nor by car', car.in && car.wet === 0 && car.fast > 2, car);
  },
  async cars(run) {
    const at = (x: number, z: number, most: string) => run<{ most: number; mean: number; near: number }>(`hunt.traffic.cars.length = 0; hunt.traffic.most = ${most}; hunt.traffic.kerbs = ${most === '10' ? 0 : 'window.__kerbs'}; player.teleport(f.clone().set(${x}, 18.35, ${z}), 1.5); T.step(30); let sum = 0, near = 0, n = 0; T.step(20, () => { n++; sum += hunt.traffic.cars.length; near += hunt.traffic.cars.filter((c) => Math.hypot(c.x - f.x, c.z - f.z) < 90).length; }); return { most: hunt.traffic.most, mean: +(sum / n).toFixed(1), near: +(near / n).toFixed(1) };`);
    // At the station, in Brunnsparken, where only trams go, and by the cathedral; and as it was, ten of them, for comparison.
    const got = [], was = []; for (const [x, z] of [[66, -306], [322, -400], [700, -540]]) { was.push(await at(x, z, '10')); got.push(await at(x, z, 'window.__most')); }
    want('cars about wherever one is, and near enough to be met', got.every((g) => g.mean > 14) && got.reduce((n, g) => n + g.near, 0) / 3 >= 4, { got, was });
  },
  async tram(run) {
    const r = await run<{ foot: number; aboard: number; kept: boolean; fast: number; off: number; clock: number }>(`const rate = (s) => { const a = __us.time; __us.step(s, 60); return (__us.time - a) / s; }; T.home(); const foot = rate(2);
      let on = null; for (let i = 0; i < 40 && !on; i++) { __us.ride(); __us.step(0.3, 60); on = __us.aboard(); if (!on) __us.step(4, 30); } rate(3); let fast = 0; const a0 = __us.time; for (let i = 0; i < 160; i++) { const x = f.x, z = f.z; __us.step(0.25, 60); if (__us.aboard()) fast = Math.max(fast, Math.hypot(f.x - x, f.z - z) / 0.25); } const aboard = (__us.time - a0) / 40, kept = !!__us.aboard();
      T.home(); __us.step(3, 60); return { foot, aboard: +aboard.toFixed(2), kept, fast: +fast.toFixed(1), off: +rate(2).toFixed(2), clock: __us.time };`);
    want('a tram one rides goes at town speed, and the rest of the city at its own', r.foot < 1.05 && r.aboard > 1.8 && r.fast > 10 && r.fast < 24 && r.off < 1.05, r);
  },
};
await Promise.all(Object.entries(SCENES).filter(([k]) => !only || k === only).map(async ([name, play]) => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => { bad++; console.log('!!', name, String((e as Error).stack ?? e).slice(0, 500)); });
    await page.setViewport({ width: 480, height: 270 });
    await page.goto('http://localhost:5180/?debug&jakt&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
    await rest(1000);
    await page.click('#start');
    await page.waitForFunction('window.__us?.hunt?.crowd && window.__us.hunt.horde', { timeout: 40_000 });
    await page.evaluate(TOOLS);
    await play(async (js) => (await page.evaluate(`(() => { const { hunt, player } = __us, { f, crowd } = T; ${js} })()`)) as never);
  } catch (e) { bad++; console.log('!!', name, String((e as Error).stack ?? e).slice(0, 600)); } finally { await Promise.race([browser.close(), rest(4000)]); }
}));
process.exit(bad ? 1 : 0);
