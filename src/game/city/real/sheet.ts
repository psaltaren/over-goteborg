// The facade sheet: every kind of storey, and the shops along the street, painted once at the start into one texture,
// so the whole city's walls stay one layer per square: the evening's made-up kinds and the real houses' own (`rows.ts`). Each row is one storey high and four bays wide, and repeats
// along the wall. The colour says what the wall looks like (greys, times the house's own colour); the alpha says how
// much of it is glass, which the evening lights from inside (`light.ts`).

import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace, ClampToEdgeWrapping, type Texture } from 'three';
import { canvas, mulberry32 } from '../../gfx/textures';
import { FACADES, SHOPS, type FacadeStyle, type Goods } from '../evening/style';
import { GROUNDS, STOREYS, type Ground, type Storey } from './rows';

/** Pixels: a row's height, and the sheet's width (four bays). */
const ROW = 256;
const WIDE = 1024;
const BAYS = 4;
/** The shops' rows start here, over the storeys' (the shader tells them apart by it). */
export const SHOP_ROW = FACADES.length + STOREYS.length;
export const SHOP_ROWS = Math.ceil(SHOPS.length / 2);
export const GROUND_ROW = SHOP_ROW + SHOP_ROWS;
export const ROWS = GROUND_ROW + GROUNDS.length;
/** A bay's width, and a storey's height, as near as the house allows, in meters. */
export const BAY = 3.2;

/** The part of the sheet a storey of a style covers, upward (inset, so its neighbours do not bleed in). */
export function rowOf(row: number): [number, number] {
  const inset = 2.5 / (ROWS * ROW);
  return [row / ROWS + inset, (row + 1) / ROWS - inset];
}

type Ctx = CanvasRenderingContext2D;

/** Paints on the wall and, where it is glass, on the mask. */
class Painter {
  constructor(readonly c: Ctx, readonly m: Ctx, readonly rnd: () => number) {}

  wall(x: number, y: number, w: number, h: number, colour: string): void {
    this.c.fillStyle = colour;
    this.c.fillRect(x, y, w, h);
    this.m.fillStyle = '#000';
    this.m.fillRect(x, y, w, h);
  }

  /** What is painted on glass already there: it glows with it. */
  on(x: number, y: number, w: number, h: number, colour: string): void {
    this.c.fillStyle = colour;
    this.c.fillRect(x, y, w, h);
  }

  glass(x: number, y: number, w: number, h: number, top = '#fff', bottom = '#b9a58c'): void {
    const g = this.c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    this.c.fillStyle = g;
    this.c.fillRect(x, y, w, h);
    this.m.fillStyle = '#fff';
    this.m.fillRect(x, y, w, h);
  }

  /** A shadow under a ledge or inside a reveal. */
  shade(x: number, y: number, w: number, h: number, a: number): void {
    const g = this.c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, `rgba(0,0,0,${a})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    this.c.fillStyle = g;
    this.c.fillRect(x, y, w, h);
  }
}

/** A window with its room behind: curtains, a lamp, a plant in the sill, each a little different. */
function room(p: Painter, x: number, y: number, w: number, h: number): void {
  p.glass(x, y, w, h, '#fff2d8', '#c79c6c');
  const kind = p.rnd();
  if (kind < 0.4) {
    for (const side of [0, 1]) {
      const cw = w * (0.18 + p.rnd() * 0.14);
      for (let k = 0; k < cw; k += 4) p.on(side ? x + w - k - 4 : x + k, y, 4, h, k % 8 ? '#b98f66' : '#8f6a48');
    }
  } else if (kind < 0.6) for (let k = 0; k < h * 0.55; k += 5) p.on(x, y + k, w, 3, '#a98b66');
  else {
    p.on(x + w * 0.62, y + h * 0.12, 2, h * 0.2, '#5a3c26');
    p.on(x + w * 0.62 - 9, y + h * 0.32, 20, 9, '#fffbe8');
  }
  if (p.rnd() < 0.5) for (let k = 0; k < 4; k++) p.on(x + 6 + p.rnd() * (w - 16), y + h - 14 - p.rnd() * 10, 6, 24, '#46502e');
}

/** Four bays of one storey. */
function storey(p: Painter, style: FacadeStyle['id'], y: number): void {
  const B = WIDE / BAYS;
  const grain = (a: number, n: number) => {
    for (let i = 0; i < n; i++) {
      p.c.fillStyle = p.rnd() < 0.5 ? `rgba(0,0,0,${a * p.rnd()})` : `rgba(255,255,255,${a * p.rnd()})`;
      p.c.fillRect(p.rnd() * WIDE, y + p.rnd() * ROW, 3 + p.rnd() * 26, 2 + p.rnd() * 9);
    }
  };
  if (style === 'brick') {
    p.wall(0, y, WIDE, ROW, '#c8c0ba');
    for (let r = 0; r < ROW / 8; r++) for (let x = (r % 2) * -10; x < WIDE; x += 20) {
      const v = 190 + Math.floor(p.rnd() * 60);
      p.on(x + 1, y + r * 8 + 1, 18, 6, `rgb(${v},${v - 6},${v - 10})`);
    }
  } else p.wall(0, y, WIDE, ROW, style === 'glass' ? '#8d9298' : style === 'office' ? '#d2cfca' : '#ece8e0');
  if (style !== 'glass') grain(0.09, 900);
  for (let b = 0; b < BAYS; b++) {
    const x = b * B;
    if (style === 'stone') {
      // Tall windows in carved frames, a pediment over each, a ledge along the floor.
      p.on(x, y, 10, ROW, 'rgba(0,0,0,0.12)');
      p.on(x + 60, y + 34, B - 120, 176, '#fbf7ee');
      p.shade(x + 52, y + 32, B - 104, 16, 0.45);
      p.on(x + 48, y + 20, B - 96, 13, '#fffdf6');
      room(p, x + 76, y + 48, B - 152, 154);
      p.wall(x + B / 2 - 3, y + 48, 6, 154, '#efe9dc');
      p.wall(x + 76, y + 96, B - 152, 5, '#efe9dc');
      p.on(x + 52, y + 204, B - 104, 10, '#fffdf6');
      p.shade(x + 52, y + 214, B - 104, 14, 0.4);
    } else if (style === 'brick') {
      // Arched windows with pale keystones.
      const cx = x + B / 2;
      for (const [r, colour] of [[62, '#efe6da'], [52, '#4a3a30']] as const) {
        p.c.fillStyle = colour;
        p.c.beginPath();
        p.c.arc(cx, y + 92, r, Math.PI, 0);
        p.c.rect(cx - r, y + 92, r * 2, 118);
        p.c.fill();
      }
      room(p, cx - 46, y + 74, 92, 132);
      p.wall(cx - 3, y + 74, 6, 132, '#3a2c24');
      p.wall(cx - 46, y + 112, 92, 5, '#3a2c24');
      p.on(cx - 60, y + 208, 120, 9, '#e8dfd2');
      p.shade(cx - 60, y + 217, 120, 14, 0.45);
    } else if (style === 'plaster') {
      p.shade(x + 50, y + 54, B - 100, 14, 0.35);
      p.on(x + 50, y + 58, B - 100, 136, '#fffaf0');
      room(p, x + 60, y + 68, B - 120, 116);
      p.wall(x + B / 2 - 4, y + 68, 8, 116, '#f3ecdc');
      p.on(x + 46, y + 192, B - 92, 7, '#cfc8ba');
    } else if (style === 'office') {
      // A band of windows the whole way, over a band of panels.
      p.on(x, y + 170, B, 86, '#bdb8b0');
      p.on(x, y + 170, 3, 86, '#8d8880');
      for (let k = 0; k < 2; k++) {
        const wx = x + 8 + k * (B / 2);
        p.glass(wx, y + 46, B / 2 - 14, 120, '#f6fbff', '#b8c4c8');
        // Ceiling lamps in rows, and desks against the light.
        for (let l = 0; l < 3; l++) p.on(wx + 8, y + 54 + l * 9, B / 2 - 30, 3, '#ffffff');
        p.on(wx, y + 134, B / 2 - 14, 32, '#6f747a');
        if (p.rnd() < 0.5) p.on(wx + 14 + p.rnd() * 50, y + 116, 18, 24, '#2c3036');
      }
      p.shade(x, y + 40, B, 14, 0.5);
    } else {
      for (let k = 0; k < 2; k++) {
        const wx = x + k * (B / 2) + 4;
        p.glass(wx, y + 6, B / 2 - 8, ROW - 40, '#dcecff', '#8296aa');
        for (let l = 0; l < 2; l++) p.on(wx + 10, y + 18 + l * 14, B / 2 - 30, 4, '#ffffff');
        p.on(wx, y + 170, B / 2 - 8, 46, '#596470');
      }
      p.wall(x, y + ROW - 32, B, 26, '#6b7178');
    }
  }
  // The ledge at the floor, and its shadow on the storey under it.
  if (style === 'stone' || style === 'plaster') {
    p.on(0, y + ROW - 12, WIDE, 12, '#fffdf6');
    p.shade(0, y, WIDE, 14, 0.38);
  }
}

/** What stands in a shop's window, from `x` to `x + w`, on the floor at `f`. */
function goods(p: Painter, kind: Goods, x: number, y: number, w: number, f: number): void {
  const pick = (list: string[]) => list[Math.floor(p.rnd() * list.length)];
  const dot = (cx: number, cy: number, r: number, colour: string) => {
    p.c.fillStyle = colour;
    p.c.beginPath();
    p.c.arc(cx, cy, r, 0, Math.PI * 2);
    p.c.fill();
  };
  if (kind === 'books' || kind === 'records') {
    for (let s = 0; s < 3; s++) {
      const sy = y + 26 + s * 32;
      for (let bx = x + 6; bx < x + w - 10;) {
        const bw = kind === 'books' ? 4 + p.rnd() * 6 : 22;
        const bh = kind === 'books' ? 16 + p.rnd() * 9 : 22;
        p.on(bx, sy + 24 - bh, bw, bh, pick(['#8c2f39', '#28536b', '#d9a441', '#3f6b4c', '#e8dcc4', '#5b3f73', '#c4572e']));
        bx += bw + (kind === 'books' ? 1 : 6);
      }
      p.on(x, sy + 24, w, 4, '#5a3b22');
    }
  } else if (kind === 'clothes') {
    for (let mx = x + 26; mx < x + w - 14; mx += 46) {
      const coat = pick(['#e2b007', '#20435c', '#b63a3a', '#2f5d50', '#1f1f24', '#d96a8b']);
      dot(mx, y + 26, 7, '#d8c3aa');
      p.c.fillStyle = coat;
      p.c.beginPath();
      p.c.moveTo(mx - 12, y + 36); p.c.lineTo(mx + 12, y + 36); p.c.lineTo(mx + 19, y + 92); p.c.lineTo(mx - 19, y + 92);
      p.c.fill();
      p.on(mx - 8, y + 92, 6, f - y - 96, '#26262c');
      p.on(mx + 3, y + 92, 6, f - y - 96, '#26262c');
    }
  } else if (kind === 'flowers') {
    for (let i = 0; i < w / 3; i++) {
      const fx = x + p.rnd() * w, fy = f - 14 - p.rnd() * 62;
      p.on(fx, fy, 2, f - fy - 4, '#3f6e35');
      dot(fx, fy, 4 + p.rnd() * 4, pick(['#ff5d7a', '#ffd23f', '#ffffff', '#c86bff', '#ff8a3d']));
    }
    for (let bx = x + 6; bx < x + w - 14; bx += 24) p.on(bx, f - 20, 18, 20, '#5d6f74');
  } else if (kind === 'lamps') {
    for (let lx = x + 18; lx < x + w - 8; lx += 34) {
      const drop = 14 + p.rnd() * 52;
      p.on(lx, y, 2, drop, '#3a2a1c');
      dot(lx + 1, y + drop + 8, 11, pick(['#fff6d8', '#ffd98a', '#ffb56b']));
    }
    p.on(x, f - 26, w, 6, '#6a4a2e');
  } else if (kind === 'bread' || kind === 'cafe') {
    p.on(x, f - 40, w, 40, '#5b3a22');
    for (let bx = x + 8; bx < x + w - 16; bx += 19) dot(bx + 6, f - 45, 7, pick(['#c98a45', '#a8652b', '#e3b36b']));
    // Guests by the window, and lamps over them.
    for (let gx = x + 26; gx < x + w - 14; gx += kind === 'cafe' ? 44 : 70) {
      p.on(gx, y, 2, 24, '#2a1c12');
      dot(gx + 1, y + 28, 7, '#fff3cf');
      if (kind === 'cafe') {
        dot(gx + 16, f - 66, 7, '#2a1b14');
        p.on(gx + 6, f - 59, 20, 24, pick(['#3b4a5a', '#5a2f2f', '#2f3d33']));
      }
    }
  } else {
    // A stairwell: a door mat of light, letter boxes, a plant.
    p.on(x + w * 0.15, y + 40, w * 0.25, 46, '#8d7b62');
    for (let k = 0; k < 8; k++) p.on(x + w * 0.16 + (k % 2) * w * 0.12, y + 43 + Math.floor(k / 2) * 11, w * 0.11, 8, '#c9b795');
    p.on(x + w * 0.7, f - 60, 26, 60, '#3d5a34');
  }
}

/** Two shops side by side, half the sheet each. */
function shops(p: Painter, row: number, y: number): void {
  for (let k = 0; k < 2; k++) {
    const shop = SHOPS[row * 2 + k];
    if (!shop) continue;
    const W = WIDE / 2, x = k * W;
    p.wall(x, y, W, ROW, '#4a4540');
    for (let r = 0; r < 4; r++) p.on(x, y + r * 64, W, 2, 'rgba(0,0,0,0.35)');
    p.on(x, y, W, 8, '#7d766c');
    const [top, floor] = [y + 78, y + 222];
    // Window, door, window: each with a dark frame.
    for (const [wx, ww, door] of [[x + 22, 176, false], [x + 212, 88, true], [x + 314, 176, false]] as const) {
      p.wall(wx - 6, top - 6, ww + 12, (door ? y + ROW : floor) - top + 12, '#17171a');
      p.glass(wx, top, ww, (door ? y + ROW - 4 : floor) - top, '#fffaf0', shop.light);
      if (door) {
        p.on(wx + 8, top + 40, ww - 16, 104, shop.light);
        p.wall(wx + ww / 2 - 3, top, 6, y + ROW - top, '#17171a');
        p.wall(wx, top + 34, ww, 5, '#17171a');
      } else {
        goods(p, shop.goods, wx, top, ww, floor);
        p.wall(wx + ww / 2 - 2, top, 4, floor - top, '#17171a');
      }
    }
    // The fascia, a lit strip under it: a shop the map knows has its name on the house (`signs.ts`).
    p.wall(x + 10, y + 18, W - 20, 48, '#141418');
    if (shop.goods !== 'lobby') p.glass(x + 24, y + 56, W - 48, 5, shop.sign, shop.sign);
    p.shade(x + 10, y + 66, W - 20, 12, 0.6);
  }
}

/** Bricks over a whole row, each a little different, about the colour given. */
function bricks(p: Painter, y: number, [r, g, b]: [number, number, number], spread = 26): void {
  p.wall(0, y, WIDE, ROW, `rgb(${r * 0.8},${g * 0.8},${b * 0.8})`);
  for (let k = 0; k < ROW / 8; k++) for (let x = (k % 2) * -11; x < WIDE; x += 22) {
    const v = (p.rnd() - 0.5) * spread;
    p.on(x + 1, y + k * 8 + 1, 20, 6, `rgb(${r + v},${g + v},${b + v * 0.8})`);
  }
}

/** A round-headed opening: its frame, and the glass in it. `w` wide, its arch springing at `spring`, down to `foot`. */
function arch(p: Painter, cx: number, w: number, spring: number, foot: number, frame: string, bars: string, lamp = false): void {
  const path = (c: Ctx, r: number, grow: number) => { c.beginPath(); c.arc(cx, spring, r, Math.PI, 0); c.rect(cx - r, spring, r * 2, foot - spring + grow); c.fill(); };
  p.c.fillStyle = frame;
  path(p.c, w / 2 + 9, 0);
  const g = p.c.createLinearGradient(0, spring - w / 2, 0, foot);
  g.addColorStop(0, lamp ? '#fff6dc' : '#ffeccb');
  g.addColorStop(1, lamp ? '#d8a565' : '#b98f62');
  p.c.fillStyle = g;
  path(p.c, w / 2, 0);
  p.m.fillStyle = '#fff';
  path(p.m, w / 2, 0);
  p.wall(cx - 2, spring - w / 2, 4, foot - spring + w / 2, bars);
  for (const k of [0, 0.4]) p.wall(cx - w / 2, spring + (foot - spring) * k, w, 4, bars);
}

/** Four bays of a real house's storey, after photographs of it. */
function realStorey(p: Painter, kind: Storey, y: number): void {
  const B = WIDE / BAYS;
  const each = (paint: (x: number, b: number) => void) => { for (let b = 0; b < BAYS; b++) paint(b * B, b); };
  if (kind === 'station') {
    // Yellow-brown brick, windows in pairs under round white awnings, a dentilled band.
    bricks(p, y, [204, 176, 126], 44);
    p.on(0, y + ROW - 14, WIDE, 14, '#8a714c');
    for (let x = 0; x < WIDE; x += 32) p.on(x, y + 6, 16, 14, '#8a714c');
    each((x) => {
      room(p, x + 60, y + 96, B - 120, 118);
      p.wall(x + B / 2 - 5, y + 96, 10, 118, '#4e4334');
      p.wall(x + 60, y + 150, B - 120, 5, '#4e4334');
      p.on(x + 48, y + 214, B - 96, 9, '#c9b48a');
      p.c.fillStyle = '#efeae0';
      p.m.fillStyle = '#000';
      for (const c of [p.c, p.m]) { c.beginPath(); c.arc(x + B / 2, y + 122, 78, Math.PI, 0); c.fill(); }
      for (let k = -3; k <= 3; k++) p.on(x + B / 2 + k * 21, y + 60 + Math.abs(k) * 8, 2, 62 - Math.abs(k) * 8, 'rgba(90,84,72,0.35)');
      p.shade(x + B / 2 - 78, y + 122, 156, 16, 0.4);
    });
  } else if (kind === 'post' || kind === 'postAttic') {
    bricks(p, y, [190, 152, 92], 34);
    each((x) => {
      const [w, h, top] = kind === 'post' ? [98, 124, 70] : [78, 90, 86];
      p.on(x + (B - w) / 2 - 7, y + top - 8, w + 14, h + 16, '#d3bf94');
      room(p, x + (B - w) / 2, y + top, w, h);
      p.wall(x + B / 2 - 3, y + top, 6, h, '#54604f');
      p.wall(x + (B - w) / 2, y + top + h * 0.38, w, 5, '#54604f');
    });
    if (kind === 'postAttic') { p.on(0, y, WIDE, 20, '#7f8f78'); p.shade(0, y + 20, WIDE, 20, 0.5); }
  } else if (kind === 'mosaic') {
    // The tower's patchwork of blue-grey glass and tin.
    p.wall(0, y, WIDE, ROW, '#6f7d88');
    for (let k = 0; k < 4; k++) for (let x = 0; x < WIDE; x += 64) {
      const c = ['#5b6b78', '#8794a0', '#a9b4ba', '#46545f', '#7a8790'][Math.floor(p.rnd() * 5)];
      p.on(x + 1, y + k * 64 + 1, 62, 62, c);
    }
    each((x) => { room(p, x + 26, y + 50, 132, 154); p.wall(x + 90, y + 50, 4, 154, '#39444c'); });
  } else if (kind === 'eggers' || kind === 'eggersTop') {
    p.wall(0, y, WIDE, ROW, '#e9dfc6');
    p.on(0, y + ROW - 16, WIDE, 16, '#f6efdc');
    p.shade(0, y, WIDE, 14, 0.3);
    each((x) => {
      const cx = x + B / 2;
      if (kind === 'eggers') {
        p.on(cx - 62, y + 44, 124, 176, '#f7f1e0');
        p.on(cx - 72, y + 34, 144, 13, '#fbf7ea');
        room(p, cx - 48, y + 60, 96, 158);
        p.wall(cx - 3, y + 60, 6, 158, '#4a4038');
        p.wall(cx - 48, y + 112, 96, 5, '#4a4038');
        // The hotel's red awnings.
        p.wall(cx - 54, y + 54, 108, 36, '#8e1f2e');
        p.on(cx - 54, y + 86, 108, 6, '#6d1623');
        p.on(cx - 66, y + 218, 132, 9, '#fbf7ea');
      } else {
        for (const s of [-1, 1]) arch(p, cx + s * 40, 52, y + 98, y + 206, '#f7f1e0', '#4a4038');
        p.on(x + 6, y + 40, 14, 190, '#f7f1e0');
        p.on(cx - 80, y + 206, 160, 9, '#fbf7ea');
      }
    });
  } else if (kind === 'granite' || kind === 'graniteBays') {
    // Slabs of pink granite, veined; windows in white frames.
    p.wall(0, y, WIDE, ROW, '#9c6e6c');
    for (let k = 0; k < 4; k++) for (let x = 0; x < WIDE; x += 85.33) {
      const v = Math.floor(p.rnd() * 34);
      p.on(x + 1, y + k * 64 + 1, 84, 62, `rgb(${148 + v},${104 + v},${102 + v})`);
      p.c.strokeStyle = 'rgba(92,52,56,0.28)';
      p.c.lineWidth = 3;
      for (let l = 0; l < 3; l++) { const o = p.rnd() * 60; p.c.beginPath(); p.c.moveTo(x + 2, y + k * 64 + o); p.c.lineTo(x + 82, y + k * 64 + 62 - o); p.c.stroke(); }
    }
    each((x) => {
      const w = kind === 'granite' ? 112 : 164, cx = x + B / 2;
      if (kind === 'graniteBays') p.shade(cx - w / 2 - 18, y + 28, w + 36, 200, 0.35);
      p.on(cx - w / 2 - 8, y + 52, w + 16, 146, '#e6e3dc');
      room(p, cx - w / 2, y + 60, w, 130);
      for (const k of kind === 'granite' ? [0.5] : [0.25, 0.75]) p.wall(cx - w / 2 + w * k - 4, y + 60, 8, 130, '#e6e3dc');
    });
  } else if (kind === 'timber') {
    // Upright boards, a narrow window here and there, red steel at the floor.
    p.wall(0, y, WIDE, ROW, '#8a5a34');
    for (let x = 0; x < WIDE; x += 13) p.on(x, y, 12, ROW, `rgb(${128 + p.rnd() * 34},${82 + p.rnd() * 24},${46 + p.rnd() * 18})`);
    each((x, b) => {
      for (const o of b % 2 ? [40, 150] : [22, 176]) { p.wall(x + o - 5, y + 40, 60, 186, '#3a2f2a'); room(p, x + o, y + 46, 50, 174); }
    });
    p.on(0, y + ROW - 12, WIDE, 12, '#7c2a22');
  } else if (kind === 'redGlass') {
    p.wall(0, y, WIDE, ROW, '#a8412f');
    for (let x = 0; x < WIDE; x += 128) p.on(x, y, 3, ROW, '#7f2c20');
    each((x) => {
      p.wall(x + 14, y + 34, B - 28, 150, '#dfe3e4');
      for (let k = 0; k < 3; k++) room(p, x + 22 + k * 72, y + 42, 64, 134);
    });
    p.shade(0, y, WIDE, 16, 0.4);
  } else if (kind === 'ashlar') {
    p.wall(0, y, WIDE, ROW, '#a39c8c');
    for (let k = 0; k < 6; k++) for (let x = (k % 2) * -48; x < WIDE; x += 96) {
      const v = Math.floor(p.rnd() * 20);
      p.on(x + 1, y + k * 43 + 1, 94, 41, `rgb(${156 + v},${149 + v},${133 + v})`);
    }
    each((x) => {
      p.on(x + 62, y + 48, B - 124, 158, '#bdb5a3');
      room(p, x + 74, y + 58, B - 148, 144);
      p.wall(x + B / 2 - 3, y + 58, 6, 144, '#e9e4d8');
      p.wall(x + 74, y + 106, B - 148, 5, '#e9e4d8');
    });
  } else if (kind === 'fins') {
    // Grey-brown brick in upright fins, tall narrow glass between them.
    bricks(p, y, [226, 208, 180], 30);
    each((x) => {
      for (const o of [22, 150]) {
        p.shade(x + o, y + 22, 84, 210, 0.5);
        p.wall(x + o + 8, y + 30, 68, 200, '#4c443e');
        room(p, x + o + 14, y + 36, 56, 188);
      }
      for (const o of [0, 116, 240]) p.on(x + o, y, 10, ROW, 'rgba(255,240,220,0.16)');
    });
    p.on(0, y + ROW - 14, WIDE, 14, '#cdbb9b');
  } else if (kind === 'classic') {
    // Smooth plaster, a tall window in a white surround under a small ledge of its own.
    p.wall(0, y, WIDE, ROW, '#eeeae2');
    each((x) => {
      const cx = x + B / 2;
      p.on(cx - 60, y + 46, 120, 158, '#ffffff');
      p.on(cx - 70, y + 32, 140, 12, '#ffffff');
      p.shade(cx - 66, y + 44, 132, 12, 0.4);
      room(p, cx - 48, y + 58, 96, 142);
      p.wall(cx - 3, y + 58, 6, 142, '#f4f1ea');
      p.wall(cx - 48, y + 104, 96, 5, '#f4f1ea');
      p.on(cx - 64, y + 204, 128, 9, '#ffffff');
      p.shade(cx - 64, y + 213, 128, 12, 0.35);
    });
    p.on(0, y + ROW - 10, WIDE, 10, '#ffffff');
    p.shade(0, y, WIDE, 12, 0.3);
  } else if (kind === 'bowed') {
    // Dressed stone, round-headed windows with a carved band at their springing.
    p.wall(0, y, WIDE, ROW, '#c9c5bd');
    for (let k = 0; k < 6; k++) for (let x = (k % 2) * -48; x < WIDE; x += 96) { const v = 214 + Math.floor(p.rnd() * 28); p.on(x + 1, y + k * 43 + 1, 94, 41, `rgb(${v},${v - 2},${v - 6})`); }
    each((x) => {
      arch(p, x + B / 2, 98, y + 98, y + 210, '#ffffff', '#4b4038');
      p.on(x, y + 96, B / 2 - 60, 8, '#ffffff');
      p.on(x + B / 2 + 60, y + 96, B / 2 - 60, 8, '#ffffff');
      p.on(x + B / 2 - 62, y + 210, 124, 10, '#ffffff');
      p.shade(x + B / 2 - 62, y + 220, 124, 14, 0.4);
    });
    p.on(0, y + ROW - 12, WIDE, 12, '#f6f3ec');
    p.shade(0, y, WIDE, 14, 0.4);
  } else if (kind === 'slab') {
    // Thin stone slabs, a narrow dark window in each bay.
    p.wall(0, y, WIDE, ROW, '#cfcac0');
    for (let k = 0; k < 4; k++) for (let x = 0; x < WIDE; x += 64) { const v = 214 + Math.floor(p.rnd() * 26); p.on(x + 1, y + k * 64 + 1, 62, 62, `rgb(${v},${v},${v - 3})`); }
    each((x) => { p.wall(x + B / 2 - 42, y + 38, 84, 172, '#3b3834'); room(p, x + B / 2 - 35, y + 45, 70, 158); });
  } else if (kind === 'grid') {
    // An office house: pale piers and beams, wide panes between them.
    p.wall(0, y, WIDE, ROW, '#f2f0ec');
    each((x) => {
      p.wall(x + 18, y + 40, B - 36, 146, '#3a3e42');
      for (let k = 0; k < 2; k++) room(p, x + 24 + k * 106, y + 46, 100, 134);
      p.on(x + 18, y + 186, B - 36, 46, '#d6d3cd');
      p.shade(x + 18, y + 40, B - 36, 14, 0.5);
      p.on(x, y, 3, ROW, 'rgba(60,56,50,0.3)');
    });
  } else if (kind === 'sashes') {
    // Brick, small-paned windows in white frames.
    p.wall(0, y, WIDE, ROW, '#cfcac2');
    for (let r = 0; r < ROW / 8; r++) for (let x = (r % 2) * -10; x < WIDE; x += 20) { const v = 216 + Math.floor(p.rnd() * 39); p.on(x + 1, y + r * 8 + 1, 18, 6, `rgb(${v},${v},${v})`); }
    each((x) => {
      const cx = x + B / 2;
      p.on(cx - 60, y + 56, 120, 146, '#ffffff');
      room(p, cx - 48, y + 66, 96, 126);
      for (const k of [-16, 16]) p.wall(cx + k - 2, y + 66, 4, 126, '#ffffff');
      for (const k of [0.33, 0.66]) p.wall(cx - 48, y + 66 + 126 * k, 96, 4, '#ffffff');
      p.on(cx - 66, y + 202, 132, 9, '#ffffff');
    });
  } else if (kind === 'church') {
    // The whole height of a church's wall: a base, a tall round-headed window, a cornice.
    p.wall(0, y, WIDE, ROW, '#e6e2da');
    for (let r = 0; r < ROW / 4; r++) for (let x = (r % 2) * -4; x < WIDE; x += 9) if (p.rnd() < 0.5) p.on(x, y + r * 4, 8, 3, `rgba(110,96,74,${0.08 + p.rnd() * 0.14})`);
    each((x) => arch(p, x + B / 2, 78, y + 102, y + 196, '#f8f4ea', '#51605a'));
    p.on(0, y, WIDE, 18, '#fbf8f0');
    p.shade(0, y + 18, WIDE, 9, 0.45);
    p.on(0, y + ROW - 20, WIDE, 20, '#a9a59d');
  } else {
    // Yellow brick with tall pointed-looking windows and pale surrounds, its tint from the house.
    p.wall(0, y, WIDE, ROW, '#cfcac2');
    for (let r = 0; r < ROW / 8; r++) for (let x = (r % 2) * -10; x < WIDE; x += 20) { const v = 214 + Math.floor(p.rnd() * 40); p.on(x + 1, y + r * 8 + 1, 18, 6, `rgb(${v},${v},${v})`); }
    each((x) => arch(p, x + B / 2, 92, y + 100, y + 212, '#fffaf0', '#4a3c30'));
    p.on(0, y + ROW - 10, WIDE, 10, '#fffaf0');
  }
}

/** Four bays of a real house's ground floor. */
function realGround(p: Painter, kind: Ground, y: number): void {
  const B = WIDE / BAYS;
  if (kind === 'stationDoors') bricks(p, y, [194, 166, 118], 44);
  else if (kind === 'postArches') bricks(p, y, [184, 146, 88], 30);
  else if (kind === 'finDoors') bricks(p, y, [220, 202, 174], 30);
  else if (kind === 'rustic' || kind === 'arcade') {
    p.wall(0, y, WIDE, ROW, '#b9b5ad');
    for (let k = 0; k < 5; k++) for (let x = (k % 2) * -64; x < WIDE; x += 128) { const v = 206 + Math.floor(p.rnd() * 26); p.on(x + 2, y + k * 52 + 2, 124, 48, `rgb(${v},${v - 2},${v - 6})`); }
  } else p.wall(0, y, WIDE, ROW, { eggersArches: '#e2d6bb', brass: '#5f4a2c', shopfront: '#2b2c2f', plainDoors: '#a59d8d', veranda: '#eee6d0' }[kind]);
  for (let b = 0; b < BAYS; b++) {
    const x = b * B, cx = x + B / 2;
    if (kind === 'finDoors') { for (const o of [30, 146]) { p.wall(x + o - 6, y + 70, 92, 186, '#4c443e'); p.glass(x + o, y + 76, 80, 180, '#fff4dc', '#d8a565'); p.wall(x + o + 38, y + 76, 4, 180, '#3a332e'); } }
    else if (kind === 'rustic') {
      // A plain stone storey: windows, and a door in one bay of four.
      p.on(cx - 60, y + 66, 120, b === 1 ? 190 : 134, '#f4f1ea');
      if (b === 1) { p.wall(cx - 48, y + 78, 96, 178, '#4a3828'); p.glass(cx - 40, y + 86, 80, 44, '#ffeccb', '#c79c6c'); }
      else { room(p, cx - 48, y + 76, 96, 116); p.wall(cx - 3, y + 76, 6, 116, '#f4f1ea'); }
    } else if (kind === 'arcade') {
      // Shops behind wide round arches.
      arch(p, cx, 172, y + 118, y + ROW - 14, '#f4f1ea', '#2c2a28', true);
      p.on(x, y + ROW - 14, B, 14, '#8d8880');
    } else if (kind === 'stationDoors') arch(p, cx, 118, y + 92, y + ROW, '#d6c096', '#3d2f22', true);
    else if (kind === 'postArches') { arch(p, cx, 122, y + 98, y + 214, '#d8c598', '#4b5648', true); p.on(x, y + 222, B, 34, '#8f897c'); }
    else if (kind === 'eggersArches') { arch(p, cx, 126, y + 96, y + 232, '#f4ecd8', '#4a3a2c', true); p.on(x, y + 240, B, 16, '#a89f8c'); for (let k = 0; k < 5; k++) p.on(x, y + 44 + k * 44, 44, 3, 'rgba(90,78,56,0.3)'); }
    else if (kind === 'veranda') {
      // A glazed veranda: cream posts, tall panes with small ones over them, a low panelled wall.
      for (let k = 0; k < 3; k++) {
        const [l, w] = [x + 10 + k * 82, 72];
        p.glass(l, y + 62, w, 34, '#fff3d8', '#efcf9a');
        p.glass(l, y + 104, w, 96, '#fff3d8', '#d9ab72');
        p.on(l, y + 212, w, 34, '#ddd3b8');
      }
      p.on(x, y + 22, B, 26, '#86b09a');
    } else if (kind === 'plainDoors') {
      for (let k = 0; k < 4; k++) p.on(x, y + k * 64, B, 3, 'rgba(50,44,34,0.35)');
      if (b === 2) { p.wall(cx - 52, y + 70, 104, 186, '#4a3423'); p.glass(cx - 40, y + 82, 80, 44, '#ffeccb', '#c79c6c'); }
      else { p.on(cx - 66, y + 62, 132, 142, '#c9c1b0'); room(p, cx - 56, y + 72, 112, 124); p.wall(cx - 3, y + 72, 6, 124, '#e9e4d8'); }
    } else {
      // Shop windows the whole way, under a band for the names: brass and round pillars, or dark steel.
      const frame = kind === 'brass' ? '#7d6238' : '#1a1b1d';
      p.wall(x, y, B, 66, kind === 'brass' ? '#8a6c3c' : '#26272a');
      p.wall(x, y + 66, B, ROW - 66, frame);
      const door = b === 1;
      p.glass(x + 14, y + 74, B - 28, (door ? ROW : 222) - 74, '#fff8e8', '#dcb27a');
      if (door) { p.wall(cx - 3, y + 74, 6, ROW - 74, frame); p.wall(x + 14, y + 112, B - 28, 6, frame); }
      else goods(p, (['clothes', 'cafe', 'books', 'lamps'] as const)[b], x + 14, y + 74, B - 28, y + 222);
      if (kind === 'brass') { p.wall(x - 13, y + 66, 26, ROW - 66, '#8c5c5a'); p.on(x - 9, y + 66, 7, ROW - 66, '#b08482'); }
      p.shade(x, y + 66, B, 14, 0.5);
    }
  }
  if (kind !== 'shopfront') { p.on(0, y, WIDE, 9, 'rgba(255,246,224,0.55)'); p.shade(0, y + 9, WIDE, 12, 0.35); }
}

let sheet: Texture | null = null;

/**
 * The sheet, painted the first time it is asked for: at half the size on a `phone`. In the evening look the alpha says
 * what is glass; without it (`plain`) the glass is painted as it looks by day, dark with the sky in it.
 */
export function facadeSheet(phone = false, plain = false): Texture {
  if (sheet) return sheet;
  const scale = phone ? 0.5 : 1;
  // No higher than every graphics chip can take: 4096 pixels on a phone, 8192 on a computer.
  const row = Math.min(ROW * scale, Math.floor((phone ? 4096 : 8192) / ROWS));
  const [W, H] = [WIDE * scale, ROWS * row];
  const [c, ctx] = canvas(W, H);
  const [m, mask] = canvas(W, H);
  ctx.scale(scale, row / ROW);
  mask.scale(scale, row / ROW);
  mask.fillStyle = '#000';
  mask.fillRect(0, 0, WIDE, ROWS * ROW);
  const p = new Painter(ctx, mask, mulberry32(1621));
  // Rows count upward in the texture and downward on the canvas.
  const top = (row: number) => (ROWS - row - 1) * ROW;
  const clipped = (row: number, paint: () => void) => {
    for (const g of [ctx, mask]) { g.save(); g.beginPath(); g.rect(0, top(row), WIDE, ROW); g.clip(); }
    paint();
    for (const g of [ctx, mask]) g.restore();
  };
  FACADES.forEach((f, i) => clipped(i, () => storey(p, f.id, top(i))));
  for (let r = 0; r < SHOP_ROWS; r++) clipped(SHOP_ROW + r, () => shops(p, r, top(SHOP_ROW + r)));
  STOREYS.forEach((k, i) => clipped(FACADES.length + i, () => realStorey(p, k, top(FACADES.length + i))));
  GROUNDS.forEach((k, i) => clipped(GROUND_ROW + i, () => realGround(p, k, top(GROUND_ROW + i))));
  // Colour and glass in one texture. A canvas would lose the colour where its alpha is none, so it is put together here.
  const a = ctx.getImageData(0, 0, W, H).data, b = mask.getImageData(0, 0, W, H).data;
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    const from = (H - 1 - y) * W * 4;
    data.set(a.subarray(from, from + W * 4), y * W * 4);
    for (let i = y * W * 4, k = from; k < from + W * 4; i += 4, k += 4) {
      data[i + 3] = plain ? 255 : b[k];
      if (!plain || b[k] < 128) continue;
      data[i] = 44 + data[i] * 0.2;
      data[i + 1] = 54 + data[i + 1] * 0.2;
      data[i + 2] = 64 + data[i + 2] * 0.2;
    }
  }
  // The canvases' memory goes back at once.
  c.width = m.width = 0;
  const t = new DataTexture(data, W, H, RGBAFormat);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.wrapT = ClampToEdgeWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = phone ? 4 : 8;
  t.needsUpdate = true;
  return (sheet = t);
}
