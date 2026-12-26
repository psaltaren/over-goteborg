// Five minutes of the hunt's streets at the pace of the machine, with `bun run dev` running: `bun scripts/hunt-streets.ts`.
// Stands by where the trams run and counts what goes wrong: a car in a tram, cars standing fast, people held up, errors.

import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SECONDS = 300;

async function watch(name: string, x: number, z: number): Promise<string[]> {
  const bad: string[] = [];
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => bad.push(`${name}: ${String((e as Error).stack ?? e).slice(0, 500)}`));
    await page.setViewport({ width: 320, height: 180 });
    await page.goto('http://localhost:5180/?debug&jakt&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
    await new Promise((r) => setTimeout(r, 1000));
    await page.click('#start');
    await page.waitForFunction('window.__us && __us.hunt.crowd', { timeout: 20_000 });
    await page.evaluate(`(async () => { const { player, world } = __us; player.teleport(player.feet.clone().set(${x}, 18.3, ${z}), 0); await world.settle?.(${x}, ${z}, 15000, 200);
      window.__n = { t: 0, cars: 0, tram: 0, trams: 0, still: 0, people: 0, down: 0, worst: 0 };
      window.__watch = (s) => { const { hunt, trams } = __us, n = __n, id = new Set();
        const inside = (f, x, z, m) => { const u = x - f.x, w = z - f.z, a = u * f.dx + w * f.dz, b = -u * f.dz + w * f.dx; return Math.abs(a) < f.hl + m && Math.abs(b) < f.hw + m; };
        for (let i = 0; i < s * 5; i++) { __us.step(0.2, 30); n.t += 0.2;
          const near = trams.drawn.filter((t) => t.distance < 230); n.trams = Math.max(n.trams, near.length);
          for (const c of hunt.traffic.cars) { n.cars += 1; n.worst = Math.max(n.worst, c.still); if (c.still > 20) { n.still++; const s0 = Math.sin(c.yaw), c0 = Math.cos(c.yaw), by = (o) => [((o.x - c.x) * s0 + (o.z - c.z) * c0).toFixed(1), ((o.x - c.x) * c0 - (o.z - c.z) * s0).toFixed(1)].join('/');
            n.stood = [c.x | 0, c.z | 0, 'yaw ' + c.yaw.toFixed(1), 'cars', ...hunt.traffic.cars.filter((o) => o !== c && Math.hypot(o.x - c.x, o.z - c.z) < 14).map((o) => by(o) + ' yaw ' + (o.yaw - c.yaw).toFixed(1) + ' still ' + o.still.toFixed(0) + (o.parked ? ' parked' : '')), 'people', ...hunt.out.souls.filter((o) => Math.hypot(o.x - c.x, o.z - c.z) < 9).map(by), 'trams', ...near.flatMap((t) => t.sections).filter((o) => Math.hypot(o.x - c.x, o.z - c.z) < 16).map(by)].join(' '); }
            if (near.some((t) => t.sections.some((f) => [-1.6, 0, 1.6].some((k) => inside(f, c.x + Math.sin(c.yaw) * k, c.z + Math.cos(c.yaw) * k, 0.5))))) { n.tram++; n.where = [c.x | 0, c.z | 0, c.speed.toFixed(1)].join(); } }
          n.people += hunt.crowd.minds.length; n.down += hunt.crowd.minds.filter((m) => m.actor.doll).length; }
        return n; }; })()`);
    let n: Record<string, number> = {};
    for (let t = 0; t < SECONDS; t += 5) n = (await page.evaluate('__watch(5)')) as Record<string, number>;
    const steps = n.t * 5;
    console.log(name, JSON.stringify({ cars: +(n.cars / steps).toFixed(1), people: +(n.people / steps).toFixed(1), down: +(n.down / steps).toFixed(2), mostTrams: n.trams, carInTram: n.tram, where: n.where, longestStill: +n.worst.toFixed(1) }));
    if (n.tram > 0) bad.push(`${name}: a car in a tram ${n.tram} times (${n.where})`);
    if (n.still > 25) bad.push(`${name}: cars stood fast ${n.stood}`);
    return bad;
  } catch (err) { return [...bad, `${name}: ${String(err).slice(0, 300)}`]; } finally { // Under Bun the closing can wait for ever when several browsers were opened at once.
    await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]); }
}

const only = process.argv[2];
const places = ([['Brunnsparken', 322, -400], ['Domkyrkan', 700, -540], ['Centralen', 66, -306]] as const).filter(([n]) => !only || n === only);
if (!places.length) { console.log(`FAIL no such place: ${only}`); process.exit(1); }
const bad = (await Promise.all(places.map(([n, x, z]) => watch(n, x, z)))).flat();
for (const b of bad) console.log('FAIL', b);
if (bad.length) process.exit(1);
console.log('The streets keep moving.');
process.exit(0);
