// What stands on Drottningtorget besides its houses, where OpenStreetMap has it: the round kiosk, Jaume Plensa's
// "Dröm" on its tall poles, the station's clock and the roof over its doors, benches, flower bowls, and the red slabs
// with their bands of setts. Laid into the square's own section, so it costs no draw calls.

import { CylinderGeometry, Matrix4, SphereGeometry, Vector3 } from 'three';
import { hash01 } from '../../clock';
import { rgb, scale, type RGB } from '../../gfx/color';
import type { Physics, StaticCollider } from '../../physics';
import type { Section } from '../../world/section';
import { FACADES } from '../evening/style';
import { STREET_Y, toGame, type Pt } from '../geo';
import { GROUNDS, STOREYS } from './rows';
import { facadeSheet, GROUND_ROW, rowOf } from './sheet';

/** The square of city it lies in (`cityTiles`). */
export const SQUARE_TILE = '0_-2';
/** The kiosk: its middle, and the radius of its walls and of its roof (OpenStreetMap's ways 1013465720 and 13567611). */
export const KIOSK = { at: toGame(57.7080771, 11.9733123), r: 6, roof: 7.9 };
/** The three figures of "Dröm" (Jaume Plensa, 2010). */
export const DREAM: Pt[] = [toGame(57.7080102, 11.9739652), toGame(57.7080326, 11.9739137), toGame(57.70806, 11.9739269)];
/** The benches, and the way each faces (degrees from north). */
const BENCHES: Array<[number, number, number]> = [
  [57.7080115, 11.9737061, 75], [57.7079879, 11.973716, 75], [57.7079265, 11.9737441, 75], [57.7079031, 11.9737567, 75], [57.70784, 11.9737919, 75], [57.7078149, 11.9738045, 75],
  [57.707874, 11.972622, 77], [57.7079023, 11.9726105, 75], [57.7076656, 11.9735148, 185], [57.7076637, 11.9735823, 184], [57.7076916, 11.9730922, 175], [57.707691, 11.9730579, 179],
  [57.7075823, 11.973261, 4], [57.7075804, 11.9733095, 3], [57.707578, 11.973358, 4], [57.7077957, 11.9739013, 163], [57.7078051, 11.9739567, 162], [57.707813, 11.9740069, 162],
];
/** Where the slabs lie: between the houses, under the streets that cross them. */
const PAVED = { x0: 26, x1: 124, z0: -424, z1: -304 };
const [STEEL, IRON, WOOD, STONE, RED] = [0x6c7072, 0x34383a, 0x7a5a3c, 0x8f8b84, 0x8c2f34].map(rgb);

/** @param stationWall the wall the station's doors are in, end to end, and the way it faces. */
export function layDrottningtorget(s: Section, physics: Physics, stationWall: number[]): StaticCollider[] {
  const G = STREET_Y;
  const solid: StaticCollider[] = [];
  const m = new Matrix4();
  const round = (x: number, z: number, y: number, h: number, r0: number, r1: number, sides: number, paint: RGB, layer = s.lit) => {
    const geo = new CylinderGeometry(r1, r0, h, sides);
    layer.geometry(geo, m.makeTranslation(x, y + h / 2, z), paint);
    geo.dispose();
  };

  /** A round wall of the facade sheet's storey `row`, a bay to every other side. */
  const sheet = s.dry ? s.lit : s.artLayer(facadeSheet());
  const glazed = (x: number, z: number, r: number, y0: number, y1: number, sides: number, row: number, paint: RGB = [1, 1, 1]) => {
    const [v0, v1] = rowOf(row);
    const at = (k: number, y: number) => new Vector3(x + Math.cos((k / sides) * Math.PI * 2) * r, y, z + Math.sin((k / sides) * Math.PI * 2) * r);
    for (let k = 0; k < sides; k++) sheet.quad(at(k + 1, y0), at(k, y0), at(k, y1), at(k + 1, y1), paint, { uvs: [[k / 8, v0], [(k + 1) / 8, v0], [(k + 1) / 8, v1], [k / 8, v1]] });
  };

  // The slabs, six meters at a time, a band of grey setts after every other, both ways.
  const cuts = (a: number, b: number) => {
    const out = [a];
    for (let k = 1; out[out.length - 1] < b; k++) out.push(Math.min(b, out[out.length - 1] + (k % 3 ? 6 : 1.1)));
    return out;
  };
  const [us, vs] = [cuts(PAVED.x0, PAVED.x1), cuts(PAVED.z0, PAVED.z1)];
  const y = G - 0.06;
  for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) {
    const setts = (i + 1) % 3 === 0 || (j + 1) % 3 === 0;
    const shade = 0.93 + 0.14 * hash01(i * 71 + j, 951);
    s.lit.quad(new Vector3(us[i], y, vs[j]), new Vector3(us[i], y, vs[j + 1]), new Vector3(us[i + 1], y, vs[j + 1]), new Vector3(us[i + 1], y, vs[j]), scale(rgb(setts ? 0x8b8983 : 0xc79f91), shade));
  }

  // The kiosk: glass and grey steel under a wide flat roof, a smaller storey with a red railing, a low cone on top.
  {
    const { at: [x, z], r, roof } = KIOSK;
    round(x, z, G - 0.3, 0.7, r, r, 24, STONE);
    glazed(x, z, r - 0.1, G + 0.35, G + 3.15, 24, GROUND_ROW + GROUNDS.indexOf('shopfront'));
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      round(x + Math.cos(a) * r, z + Math.sin(a) * r, G, 3.2, 0.1, 0.1, 5, STEEL);
    }
    round(x, z, G + 3.1, 0.45, roof - 0.2, roof, 24, rgb(0x7f8584));
    round(x, z, G + 4.5, 0.08, r - 0.5, r - 0.5, 24, RED);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      round(x + Math.cos(a) * (r - 0.55), z + Math.sin(a) * (r - 0.55), G + 3.5, 1.05, 0.04, 0.04, 4, RED);
    }
    round(x, z, G + 3.5, 0.9, 4, 4, 20, rgb(0x868b8a));
    glazed(x, z, 4, G + 4.35, G + 6.15, 20, FACADES.length + STOREYS.indexOf('redGlass'), rgb(0xb9bfc2));
    round(x, z, G + 6.1, 0.3, 4.8, 4.8, 20, rgb(0x7f8584));
    round(x, z, G + 6.4, 1, 4.4, 1.3, 20, rgb(0x707675));
    round(x, z, G + 7.4, 1.1, 0.07, 0.07, 5, STEEL);
    // The clock on its roof, a dial each way.
    for (const f of [1, -1]) for (let k = 0; k < 14; k++) {
      const p = (i: number) => new Vector3(x + f * Math.cos((i / 14) * Math.PI * 2) * 0.7, G + 9.1 + Math.sin((i / 14) * Math.PI * 2) * 0.7, z + f * 0.06);
      s.unlit.tri(new Vector3(x, G + 9.1, z + f * 0.06), p(k), p(k + 1), rgb(0xf3efe2));
    }
    solid.push(physics.turnedBox({ x, y: G + 2, z }, { x: r * 0.93, y: 3, z: r * 0.38 }, 0));
    for (const turn of [Math.PI / 4, Math.PI / 2, -Math.PI / 4]) solid.push(physics.turnedBox({ x, y: G + 2, z }, { x: r * 0.93, y: 3, z: r * 0.38 }, turn));
  }

  // "Dröm": figures of pale resin sitting on their heels, ten meters up.
  DREAM.forEach(([x, z], i) => {
    const top = G + 8.6 + i * 0.5, pale = rgb(0xe9dfb4);
    round(x, z, G, top - G, 0.16, 0.13, 8, rgb(0xb9bdbd));
    round(x, z, top, 0.12, 0.62, 0.62, 10, rgb(0xb9bdbd));
    const ball = (dx: number, dy: number, dz: number, rx: number, ry: number, rz: number) => {
      const geo = new SphereGeometry(1, 7, 5);
      s.unlit.geometry(geo, new Matrix4().makeScale(rx, ry, rz).setPosition(x + dx, top + 0.12 + dy, z + dz), pale);
      geo.dispose();
    };
    ball(0, 0.3, 0, 0.55, 0.32, 0.6);
    ball(0, 0.95, 0.05, 0.42, 0.68, 0.34);
    ball(0, 1.8, 0, 0.23, 0.3, 0.25);
    for (const side of [-1, 1]) { ball(side * 0.42, 0.85, -0.05, 0.13, 0.55, 0.15); ball(side * 0.3, 0.2, -0.45, 0.2, 0.17, 0.4); }
    solid.push(physics.box({ x: x - 0.2, y: G, z: z - 0.2 }, { x: x + 0.2, y: G + 4, z: z + 0.2 }));
  });

  // The station: the iron roof over the doors, and the clock in its dormer.
  {
    const [ax, az, bx, bz, nx, nz, eaves] = stationWall;
    const len = Math.hypot(bx - ax, bz - az), [dx, dz] = [(bx - ax) / len, (bz - az) / len];
    const at = (t: number, h: number, out: number) => new Vector3((ax + bx) / 2 + dx * t + nx * out, G + h, (az + bz) / 2 + dz * t + nz * out);
    const w = Math.min(5.6, len / 2 - 0.4);
    s.lit.quad(at(-w, 4.7, 0), at(-w, 4.2, 3.2), at(w, 4.2, 3.2), at(w, 4.7, 0), rgb(0x555b5c));
    s.lit.quad(at(w, 4.6, 0), at(w, 4.1, 3.2), at(-w, 4.1, 3.2), at(-w, 4.6, 0), IRON);
    s.lit.quad(at(-w, 3.9, 3.2), at(w, 3.9, 3.2), at(w, 4.25, 3.2), at(-w, 4.25, 3.2), IRON);
    // The dormer: a gable of brick through the eaves, its own steep roof, a white dial.
    const [h0, h1, half] = [eaves - 1.4, eaves + 2.3, 1.5];
    s.lit.quad(at(-half, h0, 0.3), at(half, h0, 0.3), at(half, h1, 0.3), at(-half, h1, 0.3), rgb(0xb0925f));
    for (const side of [-1, 1]) {
      const [p, q, r, t] = [at(side * half, h0, 0.3), at(side * half, h0, -3), at(side * half, h1, -3), at(side * half, h1, 0.3)];
      if (side > 0) s.lit.quad(p, q, r, t, rgb(0x9a7f52)); else s.lit.quad(q, p, t, r, rgb(0x9a7f52));
    }
    const [tip0, tip1] = [at(0, h1 + 2.6, -0.9), at(0, h1 + 2.6, -2.1)];
    const c = [at(-half - 0.2, h1, 0.5), at(half + 0.2, h1, 0.5), at(half + 0.2, h1, -3.2), at(-half - 0.2, h1, -3.2)];
    const slate = rgb(0x9a9c98);
    s.lit.tri(c[0], c[1], tip0, slate);
    s.lit.quad(c[1], c[2], tip1, tip0, scale(slate, 0.9));
    s.lit.tri(c[2], c[3], tip1, slate);
    s.lit.quad(c[3], c[0], tip0, tip1, scale(slate, 0.9));
    const dial = (r: number, out: number, paint: RGB) => {
      for (let k = 0; k < 20; k++) {
        const p = (i: number) => at(Math.cos((i / 20) * Math.PI * 2) * r, eaves + 0.6 + Math.sin((i / 20) * Math.PI * 2) * r, out);
        s.unlit.tri(at(0, eaves + 0.6, out), p(k), p(k + 1), paint);
      }
    };
    dial(0.95, 0.34, rgb(0x2c2a26));
    dial(0.84, 0.37, rgb(0xf3efe2));
    for (const [turn, long, wide] of [[0.9, 0.5, 0.07], [2.5, 0.72, 0.05]]) {
      const [cx, cy] = [Math.cos(turn), Math.sin(turn)];
      const p = (l: number, o: number) => at(cx * l - cy * o, eaves + 0.6 + cy * l + cx * o, 0.4);
      s.unlit.quad(p(-0.1, -wide), p(long, -wide), p(long, wide), p(-0.1, wide), rgb(0x1d1c1a));
    }
  }

  for (const [lat, lon, facing] of BENCHES) {
    const [x, z] = toGame(lat, lon);
    // North is +z here, and east -x.
    const f = [-Math.sin((facing * Math.PI) / 180), Math.cos((facing * Math.PI) / 180)];
    const turn = Math.atan2(f[0], f[1]);
    const frame = new Matrix4().makeRotationY(turn).setPosition(x, G, z);
    const plank = (y0: number, y1: number, z0: number, z1: number, half: number, paint: RGB) => {
      const v = (a: number, b: number, c: number) => new Vector3(a, b, c).applyMatrix4(frame);
      const [a, b, c, d] = [v(-half, y1, z0), v(-half, y1, z1), v(half, y1, z1), v(half, y1, z0)];
      s.lit.quad(a, b, c, d, paint);
      s.lit.quad(v(-half, y0, z1), v(half, y0, z1), c, b, scale(paint, 0.85));
      s.lit.quad(v(half, y0, z0), v(-half, y0, z0), a, d, scale(paint, 0.85));
    };
    plank(0.38, 0.45, -0.25, 0.25, 0.9, WOOD);
    plank(0.55, 0.9, -0.3, -0.24, 0.9, WOOD);
    plank(0, 0.38, -0.18, 0.18, 0.7, IRON);
    solid.push(physics.turnedBox({ x, y: G + 0.4, z }, { x: 0.9, y: 0.45, z: 0.3 }, turn));
  }

  // The flower bowls in front of the kiosk.
  for (const [dx, dz] of [[-13, -6], [-15.6, -7.4], [-13.4, -9.2]]) {
    const [x, z] = [KIOSK.at[0] + dx, KIOSK.at[1] + dz];
    round(x, z, G, 0.6, 0.55, 1.15, 12, rgb(0x3b332e));
    for (let k = 0; k < 12; k++) {
      const [a, r] = [k * 2.4, 0.95 * Math.sqrt((k + 0.5) / 12)];
      round(x + Math.cos(a) * r, z + Math.sin(a) * r, G + 0.5, 0.55 - r * 0.2, 0.3, 0.12, 5, rgb([0x7a4fae, 0x4f7a35, 0xc23a4a, 0xd8c94e][k % 4]));
    }
    solid.push(physics.box({ x: x - 0.8, y: G, z: z - 0.8 }, { x: x + 0.8, y: G + 0.9, z: z + 0.8 }));
  }
  return solid;
}
