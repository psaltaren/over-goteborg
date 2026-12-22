// The facade sheet: every kind of storey, and the shops along the street, painted once at the start into one texture,
// so the whole city's walls stay one layer per square. Each row is one storey high and four bays wide, and repeats
// along the wall. The colour says what the wall looks like (greys, times the house's own colour); the alpha says how
// much of it is glass, which the evening lights from inside (`light.ts`).

import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace, ClampToEdgeWrapping, type Texture } from 'three';
import { canvas, mulberry32 } from '../../gfx/textures';
import { FACADES, SHOPS, type FacadeStyle, type Goods } from './style';

/** Pixels: a row's height, and the sheet's width (four bays). */
const ROW = 256;
const WIDE = 1024;
const BAYS = 4;
/** The shops' rows start here, over the storeys' (the shader tells them apart by it). */
export const SHOP_ROW = FACADES.length;
export const SHOP_ROWS = Math.ceil(SHOPS.length / 2);
export const ROWS = SHOP_ROW + SHOP_ROWS;
/** A bay's width, and a storey's height, as near as the house allows, in meters. */
export const BAY = 3.2;

/** The part of the sheet a storey of a style covers, upward (inset, so its neighbours do not bleed in). */
export function rowOf(row: number): [number, number] {
  const inset = 1.5 / (ROWS * ROW);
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
    // The fascia, its name in lit letters.
    p.wall(x + 10, y + 18, W - 20, 48, '#141418');
    if (shop.name) {
      for (const c of [p.c, p.m]) {
        c.font = '700 34px "Avenir Next", "Segoe UI", system-ui, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = c === p.c ? shop.sign : '#fff';
        c.fillText(shop.name, x + W / 2, y + 43, W - 60);
      }
    }
    p.shade(x + 10, y + 66, W - 20, 12, 0.6);
  }
}

let sheet: Texture | null = null;

/** The sheet, painted the first time it is asked for. */
export function facadeSheet(anisotropy = 8): Texture {
  if (sheet) return sheet;
  const H = ROWS * ROW;
  const [c, ctx] = canvas(WIDE, H);
  const [m, mask] = canvas(WIDE, H);
  mask.fillStyle = '#000';
  mask.fillRect(0, 0, WIDE, H);
  const p = new Painter(ctx, mask, mulberry32(1621));
  // Rows count upward in the texture and downward on the canvas.
  const top = (row: number) => H - (row + 1) * ROW;
  const clipped = (row: number, paint: () => void) => {
    for (const g of [ctx, mask]) { g.save(); g.beginPath(); g.rect(0, top(row), WIDE, ROW); g.clip(); }
    paint();
    for (const g of [ctx, mask]) g.restore();
  };
  FACADES.forEach((f, i) => clipped(i, () => storey(p, f.id, top(i))));
  for (let r = 0; r < SHOP_ROWS; r++) clipped(SHOP_ROW + r, () => shops(p, r, top(SHOP_ROW + r)));
  // Colour and glass in one texture. A canvas would lose the colour where its alpha is none, so it is put together here.
  const a = ctx.getImageData(0, 0, WIDE, H).data, b = mask.getImageData(0, 0, WIDE, H).data;
  const data = new Uint8Array(WIDE * H * 4);
  for (let y = 0; y < H; y++) {
    const from = (H - 1 - y) * WIDE * 4;
    data.set(a.subarray(from, from + WIDE * 4), y * WIDE * 4);
    for (let x = 0; x < WIDE; x++) data[(y * WIDE + x) * 4 + 3] = b[from + x * 4];
  }
  // The canvases' memory goes back at once.
  c.width = m.width = 0;
  const t = new DataTexture(data, WIDE, H, RGBAFormat);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.wrapT = ClampToEdgeWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return (sheet = t);
}
