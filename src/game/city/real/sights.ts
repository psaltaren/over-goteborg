// What stands along the way besides the houses, where OpenStreetMap has it: Johanna on her fountain in Brunnsparken,
// the lions by the canal, Gustav II Adolf on his square, Arkaden's clock, the lanterns on the towers of Tyska kyrkan
// and Domkyrkan, and the flagpoles. After photographs, looked at and never copied. Laid into each square's own
// section, so it costs no draw calls.

import { BoxGeometry, CylinderGeometry, Matrix4, SphereGeometry, Vector3 } from 'three';
import { rgb, scale, type RGB } from '../../gfx/color';
import type { Physics, StaticCollider } from '../../physics';
import type { Section } from '../../world/section';
import { STREET_Y, TILE, toGame, type Pt } from '../geo';

const G = STREET_Y;
const [COPPER, BRONZE, GRANITE, STONE, BLACK, WHITE, DIAL, POLE] = [0x6fa892, 0x3f4a45, 0xa9a298, 0xc7bfae, 0x1d1e20, 0xf3efe2, 0x20242a, 0xd9dcdd].map(rgb);
const [FLAG_BLUE, FLAG_YELLOW] = [0x0a5fa8, 0xf5c518].map(rgb);

type Sight = { name: string; at: Pt; lay: (k: Kit, x: number, z: number) => void };

/** The few shapes they are made of, laid into a section. */
class Kit {
  readonly solid: StaticCollider[] = [];
  constructor(readonly s: Section, readonly physics: Physics, readonly phone: boolean, readonly evening: boolean) {}

  /** A round shaft from `r0` at the foot to `r1`; `turn` sets its corners. */
  round(x: number, y: number, z: number, h: number, r0: number, r1: number, sides: number, paint: RGB, turn = 0): void {
    const geo = new CylinderGeometry(r1, r0, h, this.phone ? Math.min(sides, 8) : sides, 1, false, turn);
    this.s.lit.geometry(geo, new Matrix4().makeTranslation(x, G + y + h / 2, z), paint);
    geo.dispose();
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, paint: RGB, tilt = 0): void {
    const geo = new BoxGeometry(w, h, d);
    this.s.lit.geometry(geo, new Matrix4().makeRotationZ(tilt).setPosition(x, G + y + h / 2, z), paint);
    geo.dispose();
  }

  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, paint: RGB, turn = 0): void {
    const geo = new SphereGeometry(1, this.phone ? 6 : 10, this.phone ? 5 : 7);
    this.s.lit.geometry(geo, new Matrix4().makeRotationZ(turn).multiply(new Matrix4().makeScale(rx, ry, rz)).setPosition(x, G + y, z), paint);
    geo.dispose();
  }

  /** A clock's face with its hands, facing (nx, nz): white, or gold on black. */
  dial(x: number, y: number, z: number, nx: number, nz: number, r: number, face: RGB, hands: RGB): void {
    const at = (u: number, v: number, out: number) => new Vector3(x + nz * u + nx * out, G + y + v, z - nx * u + nz * out);
    const n = this.phone ? 12 : 20, to = this.evening ? this.s.unlit : this.s.lit;
    for (let k = 0; k < n; k++) {
      const [a, b] = [(k / n) * Math.PI * 2, ((k + 1) / n) * Math.PI * 2];
      to.tri(at(0, 0, 0), at(Math.cos(a) * r, Math.sin(a) * r, 0), at(Math.cos(b) * r, Math.sin(b) * r, 0), face);
    }
    // Ten past ten, as on every picture of a clock.
    for (const [turn, long, wide] of [[2.6, 0.5, 0.06], [0.52, 0.78, 0.045]]) {
      const p = (l: number, o: number) => at((Math.cos(turn) * l - Math.sin(turn) * o) * r, (Math.sin(turn) * l + Math.cos(turn) * o) * r, 0.03);
      to.quad(p(-0.1, -wide), p(long, -wide), p(long, wide), p(-0.1, wide), hands);
    }
  }

  /** Someone standing, `h` tall from the feet up, seen all round: legs or skirts, body, arms, head. */
  figure(x: number, y: number, z: number, h: number, nx: number, nz: number, paint: RGB, skirt = false): void {
    const u = h / 1.8, side = (o: number, f: number): [number, number] => [x + (nz * o + nx * f) * u, z + (-nx * o + nz * f) * u];
    if (skirt) this.round(x, y, z, 0.95 * u, 0.3 * u, 0.17 * u, 8, scale(paint, 0.92));
    else for (const o of [-0.12, 0.12]) { const [a, b] = side(o, o * 0.8); this.round(a, y, b, 0.9 * u, 0.09 * u, 0.12 * u, 6, scale(paint, 0.85)); }
    this.round(x, y + 0.85 * u, z, 0.6 * u, 0.2 * u, 0.25 * u, 8, paint);
    this.ball(x, y + 1.62 * u, z, 0.12 * u, 0.15 * u, 0.12 * u, paint);
    const [ax, az] = side(0.32, 0.05), [bx, bz] = side(-0.42, 0.25);
    this.round(ax, y + 0.8 * u, az, 0.6 * u, 0.06 * u, 0.07 * u, 5, scale(paint, 0.9));
    this.box(bx, y + 1.12 * u, bz, 0.34 * u, 0.12 * u, 0.34 * u, scale(paint, 0.95));
  }

  stop(x: number, z: number, w: number, d: number, h = 3): void {
    this.solid.push(this.physics.box({ x: x - w, y: G, z: z - d }, { x: x + w, y: G + h, z: z + d }));
  }
}

/** A lion lying down with its head up, looking out over the canal (+x), on a block of granite. */
function lion(k: Kit, x: number, z: number): void {
  k.box(x, -0.1, z, 3.1, 1.75, 1.35, rgb(0xb39a8d));
  const y = 1.65, b = BRONZE;
  k.box(x, y, z, 2.7, 0.1, 1, scale(b, 0.8));
  k.ball(x - 0.35, y + 0.45, z, 0.95, 0.38, 0.38, b);
  k.ball(x - 0.95, y + 0.42, z, 0.45, 0.4, 0.46, b);
  k.ball(x + 0.5, y + 0.72, z, 0.45, 0.6, 0.45, scale(b, 0.86));
  k.ball(x + 0.72, y + 1.12, z, 0.34, 0.32, 0.27, scale(b, 1.1));
  k.box(x + 1.02, y + 0.95, z, 0.26, 0.2, 0.24, scale(b, 1.1));
  for (const o of [-0.28, 0.28]) k.box(x + 0.95, y + 0.08, z + o, 0.95, 0.2, 0.2, scale(b, 1.05));
  k.stop(x, z, 1.55, 0.7);
}

const pole = (h: number) => (k: Kit, x: number, z: number): void => {
  k.round(x, 0, z, h, 0.09, 0.05, 5, POLE);
  // The Swedish flag, blowing along the street.
  const [w, t] = [2.6, 1.62], y = h - 0.3 - t;
  const p = (u: number, v: number) => new Vector3(x + 0.06 + u * w, G + y + v * t - u * 0.25, z + Math.sin(u * 5) * 0.16);
  const patch = (u0: number, u1: number, v0: number, v1: number, c: RGB) => {
    k.s.lit.quad(p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1), c);
    k.s.lit.quad(p(u1, v0), p(u0, v0), p(u0, v1), p(u1, v1), c);
  };
  for (const [u0, u1] of [[0, 0.3125], [0.4375, 0.72], [0.72, 1]]) { patch(u0, u1, 0, 0.4, FLAG_BLUE); patch(u0, u1, 0.4, 0.6, FLAG_YELLOW); patch(u0, u1, 0.6, 1, FLAG_BLUE); }
  patch(0.3125, 0.4375, 0, 1, FLAG_YELLOW);
};

/** Where the towers' stone ends, in meters over the street: measured for Tyska kyrkan, from the map for Domkyrkan. */
export const TOWERS = { tyska: 31.5, dom: 30 };

export const SIGHTS: Sight[] = [
  { name: 'Johanna', at: toGame(57.706753, 11.9685879), lay(k, x, z) {
    // Såningskvinnan (Per Hasselberg, 1883), copper gone green, over the basin.
    k.round(x, 0, z, 0.3, 4.1, 4, 16, GRANITE);
    k.round(x, 0.25, z, 0.55, 3.4, 3.6, 16, STONE);
    k.round(x, 0.8, z, 0.04, 3.2, 3.2, 16, rgb(0x5d7f86));
    k.round(x, 0.8, z, 0.9, 0.7, 0.5, 8, COPPER);
    k.round(x, 1.6, z, 0.35, 0.5, 1.9, 14, scale(COPPER, 0.9));
    k.round(x, 1.9, z, 1.2, 0.75, 0.45, 8, COPPER);
    k.round(x, 3.1, z, 2, 0.36, 0.3, 8, COPPER);
    k.round(x, 5.1, z, 0.3, 0.35, 0.75, 10, scale(COPPER, 0.92));
    k.round(x, 5.4, z, 0.35, 0.4, 0.32, 8, COPPER);
    k.figure(x, 5.75, z, 2, 0, -1, COPPER, true);
    k.stop(x, z, 3.2, 3.2);
  } },
  { name: 'Lejon', at: toGame(57.7065513, 11.967769), lay: lion },
  { name: 'Lejon', at: toGame(57.7066734, 11.9677027), lay: lion },
  { name: 'Arkadens klocka', at: toGame(57.706571, 11.969425), lay(k, x, z) {
    // A blade of black ribs from the first floor to over the roof, its top cut on the slant, a white dial each way.
    const [out, high] = [z + 1.5, 26.5];
    for (let r = 0; r < 5; r++) k.box(x, 4.4, out - 1.3 + r * 0.65, 1.5, high - 4.4 - r * 0.85, 0.42, BLACK);
    k.box(x, 4.6, out, 1.1, high - 8.6, 3, scale(BLACK, 0.7));
    for (const f of [1, -1]) {
      k.dial(x + f * 0.8, 19.6, out, f, 0, 1.35, WHITE, DIAL);
      k.dial(x + f * 0.78, 19.6, out, f, 0, 1.5, BLACK, BLACK);
    }
  } },
  { name: 'Gustav II Adolf', at: toGame(57.7071188, 11.9668171), lay(k, x, z) {
    // Bengt Erland Fogelberg's king of 1854, pointing at where the town shall lie, on his tall pedestal.
    for (const [r, y, h] of [[4.6, 0, 0.35], [3.9, 0.35, 0.35], [3.2, 0.7, 0.35]]) k.round(x, y, z, h, r, r, 8, scale(GRANITE, 0.95), Math.PI / 8);
    k.box(x, 1.05, z, 2.9, 0.5, 2.9, GRANITE);
    k.box(x, 1.5, z, 2.3, 2.9, 2.3, scale(STONE, 0.94));
    k.box(x, 4.4, z, 2.7, 0.35, 2.7, GRANITE);
    k.figure(x, 4.75, z, 3.6, 0, -1, scale(COPPER, 0.8));
    k.round(x, 8.15, z, 0.1, 0.62, 0.62, 10, scale(COPPER, 0.65));
    k.round(x, 8.2, z, 0.28, 0.3, 0.26, 8, scale(COPPER, 0.65));
    k.round(x, 6, z + 0.35, 1.9, 0.75, 0.35, 8, scale(COPPER, 0.68));
    k.stop(x, z, 2.6, 2.6);
  } },
  { name: 'Tyska kyrkan', at: [628, -329.9], lay(k, x, z) {
    // The lantern in two storeys, dark copper, a dial each way, the spire over it.
    const [y, dark, green] = [TOWERS.tyska, rgb(0x4a4038), rgb(0x67907e)], e = Math.PI / 8;
    k.box(x, y, z, 12.5, 0.7, 12.1, rgb(0xcdbb8c));
    k.round(x, y + 0.7, z, 1.9, 6.2, 4.4, 8, scale(dark, 1.2), e);
    k.round(x, y + 2.6, z, 6.2, 3.9, 3.7, 8, dark, e);
    k.round(x, y + 8.8, z, 0.5, 4.5, 4.5, 8, scale(dark, 1.3), e);
    k.round(x, y + 9.3, z, 2.4, 4, 2.2, 8, scale(dark, 1.1), e);
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) k.dial(x + nx * 3.75, y + 6.6, z + nz * 3.75, nx, nz, 1.25, DIAL, rgb(0xe2c477));
    k.round(x, y + 11.7, z, 4.4, 1.9, 1.7, 8, scale(dark, 0.9), e);
    k.round(x, y + 16.1, z, 0.35, 2.4, 2.4, 8, scale(dark, 1.3), e);
    k.round(x, y + 16.4, z, 2.2, 2, 0.5, 8, green, e);
    k.round(x, y + 18.6, z, 4, 0.4, 0.05, 6, green);
    k.ball(x, y + 19.6, z, 0.4, 0.4, 0.4, rgb(0xd9b45c));
  } },
  { name: 'Domkyrkan', at: [680.6, -564.2], lay(k, x, z) {
    // The belfry of green copper over the yellow tower: an octagon with a gable and a dial each way, the dome, the
    // lantern with its cross.
    const [y, green, dark] = [TOWERS.dom, rgb(0x5f8f82), rgb(0x3f6a60)], e = Math.PI / 8;
    k.box(x, y, z, 13.6, 0.6, 13.2, rgb(0xe9dcb4));
    k.round(x, y + 0.6, z, 1.2, 6.4, 6.4, 8, scale(green, 0.9), e);
    k.round(x, y + 1.8, z, 9.2, 4.9, 4.7, 8, dark, e);
    k.round(x, y + 11.0, z, 0.5, 5.5, 5.5, 8, scale(green, 1.1), e);
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      k.box(x + nx * 4.6, y + 1.8, z + nz * 4.6, nz ? 4 : 1, 9.2, nx ? 4 : 1, green);
      k.dial(x + nx * 5.15, y + 8.7, z + nz * 5.15, nx, nz, 1.35, DIAL, rgb(0xe2c477));
      k.box(x + nx * 4.7, y + 11.4, z + nz * 4.7, nz ? 3 : 1, 0.8, nx ? 3 : 1, scale(green, 1.1));
    }
    k.ball(x, y + 11.5, z, 4.5, 4.4, 4.5, green);
    k.round(x, y + 15.4, z, 2.6, 1.25, 1.15, 8, dark, e);
    k.round(x, y + 18.0, z, 0.25, 1.6, 1.6, 8, scale(green, 1.1), e);
    k.ball(x, y + 18.2, z, 1.15, 1.2, 1.15, green);
    const gold = rgb(0xe2b84c);
    k.box(x, y + 19.3, z, 0.14, 2.1, 0.14, gold);
    k.box(x, y + 20.5, z, 0.14, 0.14, 1.1, gold);
  } },
  { name: 'Sahlgrenska husets trappa', at: [649, -350.2], lay(k, x, z) {
    // Up from either side to the door in the middle.
    const c = scale(STONE, 0.86);
    k.box(x, 0, z, 3, 1.7, 2.2, c);
    for (const side of [-1, 1]) for (let i = 0; i < 6; i++) k.box(x + side * (1.75 + i * 0.6), 0, z, 0.6, 1.45 - i * 0.25, 2, scale(c, 1 + (i % 2) * 0.05));
    k.box(x, 1.7, z + 1.05, 1.5, 2.5, 0.1, rgb(0x3a2a1e));
    k.stop(x, z, 5, 1, 2);
  } },
  { name: 'Skandiahusets torn', at: [733.5, -428.5], lay(k, x, z) {
    // The copper turret on the top of its tent of a roof.
    const c = rgb(0x7fae98);
    k.box(x, 27.4, z, 4, 1.6, 4, scale(c, 0.85));
    k.box(x, 29, z, 3, 2, 3, c);
    k.box(x, 31, z, 3.7, 0.3, 3.7, scale(c, 0.8));
    k.round(x, 31.3, z, 1.8, 0.9, 0.7, 8, scale(c, 0.85));
    k.round(x, 33.1, z, 1.8, 0.7, 0.08, 8, c);
  } },
  { name: 'Termometern', at: [746.6, -600.6], lay(k, x, z) {
    // The thermometer up the corner of Ströms: a white scale from 30 below to 40 above, red along its edge.
    const [low, high] = [4.6, 20];
    k.box(x - 0.95, low, z, 1.1, high - low, 0.24, WHITE);
    k.box(x - 0.3, low, z - 0.05, 0.22, high - low, 0.4, rgb(0xc4262e));
    for (let i = 0; i <= 14; i++) k.box(x - 0.85, low + 0.4 + (i * (high - low - 0.8)) / 14, z + 0.13, i % 2 ? 0.35 : 0.7, 0.12, 0.03, BLACK);
  } },
  { name: 'Peter Wieselgren', at: toGame(57.7045727, 11.9643506), lay(k, x, z) {
    k.box(x, 0, z, 2, 0.4, 2, scale(GRANITE, 0.9));
    k.box(x, 0.4, z, 1.3, 2.2, 1.3, GRANITE);
    k.figure(x, 2.6, z, 2.4, 1, 0, BRONZE);
    k.stop(x, z, 1, 1);
  } },
  ...([[57.7069984, 11.9675151], [57.7071647, 11.9674239], [57.7073351, 11.9673354], [57.7067522, 11.9670041], [57.7067241, 11.9668386], [57.706699, 11.9666768]] as const)
    .map(([lat, lon]): Sight => ({ name: 'flagga', at: toGame(lat, lon), lay: pole(14) })),
];

const tileOf = ([x, z]: Pt) => `${Math.floor(x / TILE)}_${Math.floor(z / TILE)}`;

/** Lays a square's sights into its section, and returns what one walks into. */
export function laySights(s: Section, physics: Physics, tile: string, phone: boolean, evening: boolean): StaticCollider[] {
  const k = new Kit(s, physics, phone, evening);
  for (const { at, lay } of SIGHTS) if (tileOf(at) === tile) lay(k, ...at);
  return k.solid;
}
