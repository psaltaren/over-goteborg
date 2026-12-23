// The picture that opens the start page of `?jakt` (`src/landing/hunt.ts`), taken in the game itself: Elias with a
// crowbar in the rain, and behind him the couriers who answered before him, each with a phone lit on the chest. Nothing
// of the game's own over it and no blood, since it is seen before the warning.
// The page shows a photograph made from it (`scripts/hunt-poster.ts`).
// With `bun run dev` running: `bun scripts/hunt-image.ts [view]` writes shots/hunt/start/jakt.jpg; `--try` writes every view
// to shots/hunt/start/ to choose from.

import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { VIEWS } from './evening-shots';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const trying = process.argv.includes('--try');
const names = trying ? ['east', 'west', 'canal', 'hamngatan', 'dom', 'kungsgatan', 'nordstan', 'arkaden'] : [process.argv[2] ?? 'dom'];
mkdirSync('shots/hunt/start', { recursive: true });

/** How far beside him the camera looks: he stands to the right, and the page's words to the left. */
const SIDE = process.argv.includes('--mid') ? 0 : 0.95;

/** In the page: the couriers dressed and posed once, then put behind Elias wherever the picture is taken. */
const CAST = `(async () => {
  const { people } = await import('/src/game/city/hunt/person.ts');
  const { reach } = await import('/src/game/city/hunt/limb.ts');
  const T = await import('/node_modules/.vite/deps/three.js').catch(() => import('three'));
  const { hunt, player } = __us, V = T.Vector3, SIDE = ${SIDE};
  hunt.crowd.most = 0; hunt.crowd.clear(); hunt.traffic.most = 0; hunt.about = false;
  const kinds = ['man2', 'kvinna1', 'man1', 'kvinna2', 'man1', 'man2', 'kvinna1', 'kvinna2', 'man1'];
  const makers = await people(kinds);
  // Across, behind (meters), and what is wrong with each: head to the side, trunk, how far each arm is out.
  const spots = [[-1.25, 1.5, 0.42, 0.12, 1, 0.75], [1.3, 1.9, -0.45, 0.16, 0.6, 1], [-2.6, 2.7, -0.4, 0.14, 0.3, 1], [0.35, 3.2, 0.35, 0.1, 1, 0.9], [2.7, 3.3, 0.5, 0.2, 1, 0.3], [-1.35, 4.2, 0.4, 0.12, 0.9, 0.9], [1.7, 5, -0.35, 0.16, 1, 0.6], [-3.7, 4.9, 0.5, 0.18, 0.2, 1], [3.9, 5.6, -0.5, 0.2, 0.9, 0.9]];
  const screen = new T.MeshBasicMaterial({ color: new T.Color(0.75, 1.15, 1.4) });
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(150,215,255,.9)'); r.addColorStop(0.3, 'rgba(110,190,255,.28)'); r.addColorStop(1, 'rgba(90,170,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const glow = new T.SpriteMaterial({ map: new T.CanvasTexture(c), blending: T.AdditiveBlending, depthWrite: false, transparent: true });
  const turn = (bone, x, y, z) => bone.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(x, y, z)));
  const all = makers.map((make, i) => {
    const p = make(), [, , head, lean, left, right] = spots[i];
    hunt.group.add(p.root);
    // Pale and drained: the atlas with most of its colour gone, on a material of its own.
    const m = p.mesh.material, img = m.map.image, a = document.createElement('canvas');
    a.width = a.height = 1024;
    const x = a.getContext('2d');
    x.filter = 'saturate(0.22) contrast(1.15) brightness(1.1)'; x.drawImage(img, 0, 0, 1024, 1024);
    const map = m.map.clone(); map.image = a; map.source = new T.Source(a); map.needsUpdate = true;
    m.map = map; m.color.setRGB(0.95, 1.22, 1.05);
    p.pose = () => {
      p.root.updateWorldMatrix(true, true);
      const rootTurn = p.root.getWorldQuaternion(new T.Quaternion());
      const tip = (name, axis, angle) => { const b = p.bones.get(name), a = b.parent.getWorldQuaternion(new T.Quaternion()).invert(); b.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(axis.clone().applyQuaternion(rootTurn).applyQuaternion(a), angle)); b.updateWorldMatrix(false, true); };
      tip('spine_01', new V(1, 0, 0), lean); tip('spine_02', new V(0, 0, 1), head * 0.35);
      tip('neck_01', new V(0, 0, 1), head * 0.7); tip('head', new V(1, 0, 0), -lean * 1.1);
      for (const [s, x, k] of [['l', 0.2, left], ['r', -0.2, right]]) {
        const hand = p.bones.get('hand_' + s), now = p.root.worldToLocal(hand.getWorldPosition(new V()));
        reach(p.bones.get('upperarm_' + s), p.bones.get('lowerarm_' + s), hand, p.root.localToWorld(now.lerp(new V(x * 1.5, 1.02 + k * 0.2, 0.62), k)));
      }
    };
    p.update(0.4 + i * 0.37, 0.9);
    p.root.updateWorldMatrix(true, true);
    const chest = p.bones.get('spine_03'), phone = new T.Mesh(new T.BoxGeometry(0.075, 0.15, 0.012), screen), light = new T.Sprite(glow);
    light.scale.setScalar(0.3);
    p.root.add(phone, light); p.phone = phone; p.light = light; p.chest = chest;
    return p;
  });
  // The crowbar: a bar with a bent claw, in his right hand.
  const bar = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([[0, -0.16, 0], [0, 0, 0], [0, 0.3, 0], [0, 0.5, 0], [0, 0.56, 0.02], [0, 0.575, 0.065], [0, 0.55, 0.11]].map((p) => new V(...p))), 40, 0.0145, 10), new T.MeshBasicMaterial({ color: new T.Color(0.05, 0.01, 0.009) }));
  hunt.group.add(bar);
  const me = hunt.me;
  me.pose = () => {
    me.root.updateWorldMatrix(true, true);
    const hand = me.bones.get('hand_r'), at = me.root.localToWorld(new V(-0.33, 1.06, 0.2));
    reach(me.bones.get('upperarm_r'), me.bones.get('lowerarm_r'), hand, at);
    const q = me.root.getWorldQuaternion(new T.Quaternion());
    bar.position.copy(hand.getWorldPosition(new V())).add(new V(-0.02, -0.03, 0.06).applyQuaternion(q));
    bar.quaternion.copy(q).multiply(new T.Quaternion().setFromEuler(new T.Euler(-0.2, -1.5, 0.35, 'ZXY')));
  };
  window.__cast = (at, to) => {
    const d = Math.hypot(to[0] - at[0], to[1] - at[1]), dx = (to[0] - at[0]) / d, dz = (to[1] - at[1]) / d;
    // He walks toward whoever looks, away from the view behind him.
    hunt.debugCam = null;
    player.teleport(player.feet.clone().set(at[0] + dx * 5, 18.3, at[1] + dz * 5), Math.atan2(dx, dz));
    player.setTouchMovement(1, 0); __us.step(1.2, 30); player.setTouchMovement(0, 0); __us.step(0.05, 30);
    player.setTouchMovement(1, 0);
    const eye = new V(), look = new V();
    hunt.debugCam = () => {
      const f = player.feet;
      eye.set(f.x - dx * 2.05 + dz * 0.1, f.y + 1.2, f.z - dz * 2.05 - dx * 0.1);
      look.set(f.x + dx * 2 + dz * SIDE, f.y + 1.36, f.z + dz * 2 - dx * SIDE);
      player.camera.position.copy(eye); player.camera.up.set(0, 1, 0); player.camera.lookAt(look);
      if (player.camera.fov !== 52) { player.camera.fov = 52; player.camera.updateProjectionMatrix(); }
    };
    __us.step(0.35, 30);
    const f = player.feet;
    all.forEach((p, i) => {
      const [across, back] = spots[i];
      p.root.position.set(f.x + dx * back + dz * across, f.y, f.z + dz * back - dx * across);
      p.root.rotation.y = Math.atan2(f.x - p.root.position.x, f.z - p.root.position.z);
      p.update(1 / 60, 0.9);
      p.root.updateWorldMatrix(true, true);
      const local = p.root.worldToLocal(p.chest.getWorldPosition(new V()));
      p.phone.position.set(local.x, local.y - 0.02, local.z + 0.2);
      p.light.position.set(local.x, local.y - 0.02, local.z + 0.24);
    });
    __us.step(1 / 60, 60);
  };
})()`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 400)));
  await page.setViewport({ width: 1920, height: 1080 });
  await page.goto('http://localhost:5180/?debug&jakt&clock=2026-12-22T17:10&weather=rain', { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 1500));
  await page.click('#start');
  await page.waitForFunction('window.__us?.hunt?.crowd', { timeout: 30_000 });
  await page.addStyleTag({ content: '.hunt, .hud, .pause { display: none !important; }' });
  await page.evaluate(CAST);
  for (const name of names) {
    const { at, to } = VIEWS[name];
    await page.evaluate(`__cast(${JSON.stringify(at)}, ${JSON.stringify(to)})`);
    await new Promise((r) => setTimeout(r, 120));
    await page.screenshot({ path: trying ? `shots/hunt/start/${name}.jpg` : 'shots/hunt/start/jakt.jpg', type: 'jpeg', quality: 78 });
    await page.evaluate('__us.player.setTouchMovement(0, 0)');
  }
} finally {
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]);
}
process.exit(0);
