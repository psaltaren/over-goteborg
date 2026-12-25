// The six ends of the hunt (`?jakt`), with `bun run dev` running: `bun scripts/hunt-ends.ts`. For each, what was done
// with the parcel is set, the station is walked into, and its three waves are got through at once; then one's telephone
// is answered, or one walks out while it rings. Fails if Mira is not where she should be in the last wave, if the
// telephone cannot be answered or left, if the wrong end is told, if it is told before it is seen, if the rain does not
// stop outside, or if what is left of an end is still there after a new start. Pictures in shots/hunt/ends/.

import { mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import sv from '../src/game/i18n/sv.json';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', OUT = 'shots/hunt/ends';
const touch = process.argv.includes('--touch'), only = process.argv.includes('--only') ? Number(process.argv[process.argv.indexOf('--only') + 1]) : null;
mkdirSync(OUT, { recursive: true });
const ENDS = [
  { deed: 'left', heard: false, mira: 'gone', answer: true }, { deed: 'opened', heard: false, mira: 'gone', answer: true }, { deed: 'thrown', heard: false, mira: 'called', answer: true },
  { deed: 'left', heard: false, mira: 'gone', answer: false }, { deed: 'opened', heard: false, mira: 'gone', answer: false }, { deed: 'left', heard: true, mira: 'here', answer: false },
];
const bad: string[] = [], rest = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function play(n: number): Promise<void> {
  const { deed, heard, mira, answer } = ENDS[n], tag = `${touch ? 'touch-' : ''}${n}`;
  const want = (what: string, ok: boolean, seen: unknown) => { if (!ok) bad.push(`${tag}: ${what} ${JSON.stringify(seen)}`); console.log(`${ok ? 'ok ' : 'BAD'} ${tag} ${what}${ok ? '' : `: ${JSON.stringify(seen)}`}`); };
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => bad.push(`${tag}: ${String((e as Error).stack ?? e).slice(0, 400)}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) bad.push(`${tag}: ${m.text().slice(0, 300)}`); });
    await page.setViewport(touch ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1280, height: 720 });
    await page.goto('http://localhost:5180/?debug&jakt&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
    await rest(1000);
    await page.click('#start');
    await page.waitForFunction('window.__us?.hunt?.horde && window.__us.hunt.crowd', { timeout: 40_000 });
    const run = <V>(code: string) => page.evaluate(`(() => { const { hunt, player } = __us; ${code} })()`) as Promise<V>;
    const snap = async (name: string) => writeFileSync(`${OUT}/${tag}-${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 86 }));
    // Kept and read again, as after a night's sleep.
    await run(`hunt.resume(2, ${JSON.stringify({ deed, heard })}); T = { said: [], prompts: [] }; const m = hunt.message.bind(hunt); hunt.message = (id) => { T.said.push(id); m(id); };`);
    await rest(1500);
    for (let i = 0; i < 40 && !(await run<boolean>('return hunt.inside;')); i++) { await run(`hunt.body.health = 100; const f = player.feet, way = hunt.ground.path(f.x, f.z, 16.4, -4, 2) ?? [], w = way.find((q) => Math.hypot(q[0] - f.x, q[1] - f.z) > 1.2) ?? [30, -4]; player.yaw = Math.atan2(-(w[0] - f.x), -(w[1] - f.z)); player.setTouchMovement(1, 0); __us.step(0.4, 30); player.setTouchMovement(0, 0);`); await rest(120); }
    await rest(600);
    let last: { mira: string; about: boolean; far: number } | null = null, phones = 0;
    for (let w = 1; w <= 3; w++) {
      await run('hunt.body.health = 100; __us.step(1, 30);');
      if (w === 3) {
        if (mira === 'called') {
          await run(`const w = hunt.mira.walker; const at = hunt.floor.somewhere(w.x, w.z, 2.6, 3.8, Math.random); player.teleport(player.feet.clone().set(at[0], hunt.mira.y + 0.05, at[1]), Math.atan2(-(w.x - at[0]), -(w.z - at[1]))); __us.step(0.4, 30);`);
          await snap('called');
          const still = await run<{ moved: number; offer: string | null; mira: string; phones: number }>(`const w = hunt.mira.walker, x = w.x, z = w.z; hunt.horde.clear(); __us.step(2, 30); const moved = Math.hypot(w.x - x, w.z - z); const at = hunt.floor.somewhere(w.x, w.z, 0.9, 1.7, Math.random); player.teleport(player.feet.clone().set(at[0], hunt.mira.y + 0.05, at[1]), Math.atan2(-(w.x - at[0]), -(w.z - at[1]))); __us.step(0.1, 30); const offer = hunt.offer; hunt.use(); return { moved, offer, mira: hunt.night.mira, phones: hunt.phones };`);
          want('Mira is called, stands still, and is freed by the telephone being taken', still.moved < 0.05 && still.offer === sv.jakt.freeMira && still.mira === 'here' && still.phones > 0, still);
          last = { mira: 'called', about: true, far: 0 };
        } else last = await run(`return { mira: hunt.night.mira, about: hunt.about && hunt.mira.person.root.visible, far: hunt.mira.distance(player.feet) };`);
      }
      phones = Math.max(phones, await run<number>('return hunt.phones;'));
      await run(`hunt.horde.killed += 99; __us.step(0.3, 30); hunt.board.strike(999); __us.step(0.3, 30);`);
    }
    want('Mira is where she should be', last!.mira === mira && (mira === 'here' ? last!.about && last!.far < 25 : true), last);
    want('the parcel’s telephone is one’s own only when it was opened', deed === 'opened' ? phones > 0 : mira === 'called' || phones === 0, phones);
    await run('hunt.body.health = 100; __us.step(10, 30);');
    const rings = await run<{ act: string; offer: string | null; goal: string; sealed: boolean; asking: boolean }>(`return { act: hunt.night.act, offer: hunt.offer, goal: document.querySelector('.hunt-goal').textContent, sealed: hunt.sealed, asking: hunt.panel.asking };`);
    want('the telephone rings, and it is said what can be done', rings.act === 'answer' && rings.offer === sv.jakt.answer && rings.goal === sv.jakt.goalAnswer && !rings.sealed && !rings.asking, rings);
    if (answer) await run('hunt.use();');
    else {
      // Out through the doors, on foot.
      await run('player.teleport(player.feet.clone().set(21, player.feet.y + 0.05, -4), Math.PI / 2);');
      for (let i = 0; i < 25 && (await run<boolean>('return hunt.inside;')); i++) { await run('player.yaw = Math.PI / 2; player.setTouchMovement(1, 0); __us.step(0.3, 30); player.setTouchMovement(0, 0);'); await rest(60); }
      await page.waitForFunction('!document.querySelector(".hud-fade.is-on")', { timeout: 3000 }).catch(() => {});
      await rest(500);
    }
    await run('__us.step(1.5, 30);');
    const early = await run<{ asking: boolean; outro: number | null }>('return { asking: hunt.panel.asking, outro: hunt.outro?.end ?? null };');
    want('how it ends is seen before it is told', !early.asking && early.outro === n, early);
    await snap('a');
    await run('__us.step(Math.max(0, 6.3 - hunt.outro.t), 30);');
    await snap('b');
    const scene = await run<{ rain: string; box: boolean; cell: boolean }>(`return { rain: __us.weather.state.kind, box: hunt.box.visible, cell: hunt.cell.visible };`);
    want('outside the rain has stopped; inside a telephone is at an ear', answer ? scene.cell : scene.rain !== 'rain' && scene.box === (n === 3), scene);
    await run('__us.step(2, 30);');
    await rest(200);
    const told = await page.evaluate("({ title: document.querySelector('.hunt-card h2')?.textContent, text: document.querySelector('.hunt-card')?.innerText, seen: localStorage.getItem('over-goteborg:jakt-slut') })") as { title: string; text: string; seen: string };
    want('the right end is told, and kept count of', told.title === sv.jakt.ends[n].title && told.seen === `[${n}]` && told.text.includes('1 av 6'), told);
    await snap('c');
    // From the start again: nothing of it is left.
    await page.evaluate("document.querySelector('.hunt-card button').click()");
    await rest(1300);
    const again = await run<Record<string, unknown>>(`__us.step(0.5, 30); return { chapter: hunt.story.chapter, night: hunt.night === null, rain: __us.weather.state.kind, box: hunt.box.visible, cell: hunt.cell.visible, outro: hunt.outro, on: player.enabled, tale: hunt.tale.deed, box2: Math.round(hunt.box.position.x) };`);
    want('and from the start again nothing of it is left', again.chapter === 'fetch' && again.night === true && again.rain === 'rain' && again.box === true && !again.cell && !again.outro && again.on === true && again.tale === 'left', again);
  } catch (err) { bad.push(`${tag}: ${String((err as Error).stack ?? err).slice(0, 500)}`); } finally { await Promise.race([browser.close(), rest(5000)]); }
}
const all = only === null ? ENDS.map((_, i) => i) : [only];
await Promise.all([0, 1, 2].map(async () => { for (let n = all.shift(); n !== undefined; n = all.shift()) await play(n); }));
for (const b of new Set(bad)) console.log('!!', b);
process.exit(bad.length ? 1 : 0);
