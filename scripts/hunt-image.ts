// The picture on the start page of `?jakt` (`src/landing/hunt.ts`), taken in the game itself: the one in the yellow
// raincoat in the rain, with nothing of the game's own over it and no blood, since it is seen before the warning.
// With `bun run dev` running: `bun scripts/hunt-image.ts [view]` writes public/jakt.jpg; `--try` writes every view
// to shots/hunt/start/ to choose from.

import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { VIEWS } from './evening-shots';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const trying = process.argv.includes('--try');
const names = trying ? ['tracks', 'east', 'west', 'canal', 'sodra', 'hamngatan', 'dom', 'kungsgatan', 'nordstan', 'arkaden'] : [process.argv[2] ?? 'nordstan'];
if (trying) mkdirSync('shots/hunt/start', { recursive: true });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 400)));
  await page.setViewport({ width: 1200, height: 630 });
  await page.goto('http://localhost:5180/?debug&jakt&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 1500));
  await page.click('#start');
  await page.waitForFunction('window.__us', { timeout: 30_000 });
  await page.addStyleTag({ content: '.hunt, .hud, .pause { display: none !important; }' });
  for (const name of names) {
    const { at, to } = VIEWS[name];
    const shown = await page.evaluate(`(() => {
      const { hunt, player } = __us, at = ${JSON.stringify(at)}, to = ${JSON.stringify(to)};
      const d = Math.hypot(to[0] - at[0], to[1] - at[1]), dx = (to[0] - at[0]) / d, dz = (to[1] - at[1]) / d;
      const yaw = Math.atan2(-dx, -dz), v = player.feet.clone();
      hunt.debugCam = null;
      hunt.about = true;
      player.teleport(v.clone().set(at[0], 18.3, at[1]), yaw);
      __us.step(1.5, 30);
      hunt.mira.person.blood.value = 0;
      // Behind the player's shoulder, running; and the camera ahead of them both, looking back.
      const c = hunt.ground.nearest(at[0] - dx * 2.6 + dz * 1.9, at[1] - dz * 2.6 - dx * 1.9, 4, 1);
      if (c < 0) return 'no room';
      hunt.mira.place(...hunt.ground.at(c));
      hunt.hunter.chase([at[0], at[1]]);
      const eye = v.clone(), look = v.clone();
      hunt.debugCam = () => {
        const f = player.feet, m = hunt.mira.walker, y = f.y;
        eye.set(f.x + dx * 2.7 + dz * 0.5, y + 1.3, f.z + dz * 2.7 - dx * 0.5);
        look.set(f.x * 0.55 + m.x * 0.45, y + 1.25, f.z * 0.55 + m.z * 0.45);
        player.camera.position.copy(eye);
        player.camera.lookAt(look);
      };
      player.setTouchMovement(1, 0);
      player.setTouchRunning(true);
      __us.step(0.8, 30);
      return Math.round(hunt.mira.distance(player.feet) * 10) / 10 + ' m off';
    })()`);
    console.log(name, shown);
    await new Promise((r) => setTimeout(r, 120));
    await page.screenshot({ path: trying ? `shots/hunt/start/${name}.jpg` : 'public/jakt.jpg', type: 'jpeg', quality: 80 });
    await page.evaluate('__us.player.setTouchMovement(0, 0)');
  }
} finally {
  await browser.close();
}
