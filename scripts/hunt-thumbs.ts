// Two thumbs on a phone in the hunt (`?jakt`), with `bun run dev` running: `bun scripts/hunt-thumbs.ts`. One holds the
// stick while the other taps: running goes on and off without a stop, one can jump on the way, and being taken hold of
// leaves the button telling the truth. The stick comes to the thumb, the striking thumb turns the view, the pistol is drawn
// to whoever is nearly in the sight, and nothing lies over anything in the size a browser with its bars leaves. Real touches, since a second finger never makes a click. Pictures in shots/hunt/thumbs/.

import { mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = 'shots/hunt/thumbs';
mkdirSync(OUT, { recursive: true });
const bad: string[] = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function thumbs(name: string, width: number, height: number): Promise<void> {
  const page = await (await browser.createBrowserContext()).newPage();
  page.on('pageerror', (e) => bad.push(`${name}: ${String((e as Error).stack ?? e).slice(0, 400)}`));
  await page.setViewport({ width, height, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.goto('http://localhost:5180/?debug&jakt&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 1000));
  await page.click('#start');
  await page.waitForFunction('window.__us?.hunt?.crowd', { timeout: 40_000 });
  const cdp = await page.createCDPSession();
  type Dot = { x: number; y: number; id: number };
  const send = (type: string, touchPoints: Dot[]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints });
  const middle = (at: string) => page.evaluate((s) => { const r = document.querySelector(s)!.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, at);
  const now = () => page.evaluate(`(() => { const p = __us.player; __us.step(1 / 60, 60); return { runs: p.running, ahead: p.wanted[0], lit: document.querySelector('[data-action=run]').getAttribute('aria-pressed') === 'true' }; })()`) as Promise<{ runs: boolean; ahead: number; lit: boolean }>;
  const want = (what: string, ok: boolean, got: unknown) => { console.log(`${ok ? 'ok ' : 'BAD'} ${name}, ${what}: ${JSON.stringify(got)}`); if (!ok) bad.push(`${name}, ${what}`); };

  const stick = await middle('.touch-stick'), run = await middle('[data-action=run]'), jump = await middle('[data-action=jump]');
  const left = { x: stick.x, y: stick.y - 34, id: 1 };
  const tap = async (at: { x: number; y: number }) => { await send('touchStart', [left, { ...at, id: 2 }]); await new Promise((r) => setTimeout(r, 60)); await send('touchEnd', [{ ...at, id: 2 }]); await new Promise((r) => setTimeout(r, 60)); };
  await send('touchStart', [{ ...stick, id: 1 }]);
  await send('touchMove', [left]);
  const walks = await now();
  want('the stick walks', walks.ahead > 0.5 && !walks.runs, walks);
  await tap(run);
  const runs = await now();
  want('a tap runs without a stop', runs.ahead > 0.5 && runs.runs && runs.lit, runs);
  await page.evaluate('window.__jumps = 0; { const p = __us.player, j = p.jump.bind(p); p.jump = () => { window.__jumps++; j(); }; }');
  await tap(jump);
  const jumps = await page.evaluate('window.__jumps');
  want('one jump on the run', jumps === 1, jumps);
  await page.evaluate('__us.player.resetInput()');
  const held = await now();
  want('taken hold of, the button tells the truth', held.runs === held.lit, held);
  await page.evaluate("window.dispatchEvent(new Event('resize'))");
  const sized = await now();
  want('the browser\'s bar coming and going does not stop the running', sized.runs && sized.lit, sized);
  await send('touchEnd', []);
  await send('touchStart', [{ ...run, id: 3 }]); await send('touchEnd', []);
  await new Promise((r) => setTimeout(r, 400));
  const off = await now();
  want('one finger alone turns it off once', !off.runs && !off.lit, off);

  // The stick comes to a thumb that comes down beside it, and goes home after.
  const low = { x: width * 0.38, y: height * 0.62, id: 4 };
  await send('touchStart', [low]);
  await send('touchMove', [{ ...low, y: low.y - 30 }]);
  const near = await middle('.touch-stick'), floats = await now();
  await send('touchEnd', []);
  const home = await middle('.touch-stick');
  want('the stick comes to the thumb and goes home', floats.ahead > 0.5 && Math.hypot(near.x - low.x, near.y - low.y) < 2 && Math.hypot(home.x - stick.x, home.y - stick.y) < 2, { floats, near, home });

  /** What lies over what, or off the screen. */
  const over = () => page.evaluate(`(() => { const all = [...document.querySelectorAll('.hunt-mute, .hunt-side > *, .hunt-gun, .hunt-stars, .hunt-eye, .hunt-turbo, .hunt-phone.is-on, .hud-status, .hunt-buttons button, .touch-controls button, .touch-stick, .hud-caption.is-on')].filter((e) => !e.hidden && e.getClientRects().length && getComputedStyle(e).opacity !== '0' && getComputedStyle(e).visibility !== 'hidden').map((e) => [e.className || e.dataset.action, e.getBoundingClientRect()]).filter(([, r]) => r.width);
    return all.flatMap(([n, r], i) => [...(r.top < 0 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight ? [n + ' off the screen'] : []), ...all.slice(i + 1).filter(([, q]) => r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1).map(([m]) => n + ' over ' + m)]); })()`) as Promise<string[]>;
  const shown = () => page.$$eval('.hunt-buttons button', (b) => b.filter((x) => !(x as HTMLElement).hidden).map((x) => x.className.split(' ')[0].slice(3)));
  const look = async (what: string, buttons: string[]) => {
    await new Promise((r) => setTimeout(r, 700));
    const lies = await over(), there = await shown();
    writeFileSync(`${OUT}/${name}-${what}.jpg`, await page.screenshot({ type: 'jpeg', quality: 82 }));
    want(`${what}: nothing over anything`, lies.length === 0, lies);
    want(`${what}: only the buttons there is a use for`, there.join() === buttons.join(), there);
  };
  const run2 = (js: string) => page.evaluate(`(() => { const { hunt, player, evening } = __us, h = hunt.horde, f = player.feet; let step = (s) => { for (let i = 0; i < s * 60; i++) __us.step(1 / 60, 60); }; ${js} })()`);
  await look('foot', ['sneak', 'strike', 'guard']);
  await run2("const s = evening.rider.spots[0]; player.teleport(f.clone().set(s.x + 0.6, 18.35, s.z), 0.6); step(0.4);");
  await look('beside', ['sneak', 'strike', 'guard']);
  await run2('evening.rider.use(); step(0.3);');
  await look('scooter', []);
  await run2("evening.rider.use(); step(0.3); hunt.arms.gun.give(8); hunt.arms.hasBar = true; hunt.phones = 2; hunt.panel.setStars(3, false); hunt.panel.setTask('Ett litet uppdrag på vägen'); hunt.stage.hud.say(hunt.stage.touchMode ? 'Mira kastar en kofot till dig. Håll in Slå för ett tungt slag uppifrån.' : '', 9); player.teleport(f.clone().set(66, 18.35, -306), 0.6); step(0.2); const p = document.querySelector('.hunt-phone'); p.classList.add('is-on'); p.querySelector('p').textContent = 'Kväll, Elias. Ett bud till, sedan är du klar. Paketet står vid entrén.';");
  // The line lies over nobody's back: the player is seen from the hat to the shoes between it and the edge below.
  const seen = (await run2(`const c = document.querySelector('.hud-caption').getBoundingClientRect(), p = document.querySelector('.hunt-phone').getBoundingClientRect(), at = f.clone(); at.y += 1.45; at.project(player.camera); const y = (1 - at.y) / 2 * innerHeight, x = (at.x + 1) / 2 * innerWidth; return { chest: Math.round(y), across: Math.round(x), line: [Math.round(c.top), Math.round(c.bottom)], call: Math.round(p.bottom) };`)) as { chest: number; line: number[] };
  want('what is told does not lie over the player', seen.line[1] < seen.chest || seen.line[0] > seen.chest + 60, seen);
  await look('armed', ['sneak', 'strike', 'aim', 'guard', 'toss']);
  // Up with the pistol, someone a little beside the sight: it is drawn there, and a drag on the button still turns.
  // Nobody passing, on foot or in a car: one who bumps into the player moves the aim.
  const drawn = (await run2(`hunt.traffic.most = 0; hunt.traffic.cars.length = 0; const only = step; step = (t) => { for (let i = 0; i < t * 10; i++) { hunt.crowd.clear(); only(0.1); } }; const y = player.yaw, turned = [], off = [], went = [], others = []; for (const by of [-0.1, 0.06]) { hunt.aimKey = false; h.clear(); player.yaw = y; player.pitch = 0; step(0.5); hunt.aimKey = true; step(0.8); const d = h.add([f.x - Math.sin(y + by) * 9, f.z - Math.cos(y + by) * 9]), at = d.person.root.position, x0 = at.x, z0 = at.z; d.mind.think = () => null; d.attack = () => null; step(1.2); went.push(+Math.hypot(at.x - x0, at.z - z0).toFixed(2)); others.push(h.all.filter((o) => !o.dead).length); turned.push(+(player.yaw - y).toFixed(3)); const s = Math.sin(player.yaw), c = Math.cos(player.yaw), r = hunt.rear; off.push(+Math.abs((at.x - r.x) * c - (at.z - r.z) * s).toFixed(2)); } return { turned, off, went, others, label: document.querySelector('.is-strike').textContent };`)) as { turned: number[]; off: number[]; label: string };
  want('the pistol is drawn onto them, and the button fires', drawn.off.every((o) => o < 0.2) && Math.max(...drawn.turned.map(Math.abs)) > 0.03 && drawn.label === 'Skjut', drawn);
  await look('aiming', ['sneak', 'strike', 'aim', 'guard', 'toss']);
  // Held: the button and the line say the same, and the line goes with the hold.
  await run2("hunt.aimKey = false; h.clear(); step(0.6); player.pitch = 0; const d = h.add([f.x - Math.sin(player.yaw) * 0.9, f.z - Math.cos(player.yaw) * 0.9]); d.mind.rouse([f.x, f.z], 1.5); for (let i = 0; i < 40 && !hunt.hands.size; i++) step(0.1); step(0.2);");
  const hold = (await run2("return { held: hunt.hands.size, label: document.querySelector('.hunt-buttons .is-strike').textContent, line: document.querySelector('.hud-caption.is-on')?.textContent ?? '' };")) as { held: number; label: string; line: string };
  want('held, the line names the button', hold.held === 1 && hold.line.includes(hold.label), hold);
  await look('held', ['strike']);
  const free = (await run2("for (let i = 0; i < 40 && hunt.hands.size; i++) { hunt.body.health = 100; hunt.attack(); step(0.1); } h.clear(); step(0.1); return { held: hunt.hands.size, line: document.querySelector('.hud-caption.is-on')?.textContent ?? '' };")) as { held: number; line: string };
  want('loose, the line is gone', !free.held && !free.line, free);
  const strike = await middle('.hunt-buttons .is-strike'), yaw = (await run2('return player.yaw;')) as number;
  await send('touchStart', [{ ...strike, id: 5 }]);
  await send('touchMove', [{ x: strike.x - 60, y: strike.y, id: 5 }]);
  const turned = ((await run2('return player.yaw;')) as number) - yaw;
  await send('touchEnd', []);
  want('the thumb that strikes turns the view', turned > 0.05, turned);
}
try { await Promise.all([thumbs('upright', 390, 695), thumbs('small', 375, 553), thumbs('wide', 750, 342)]); } catch (err) { bad.push(String(err).slice(0, 400)); } finally { await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]); }
for (const b of bad) console.log('FAIL', b);
process.exit(bad.length ? 1 : 0);
