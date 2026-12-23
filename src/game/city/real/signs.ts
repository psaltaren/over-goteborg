// The names on the houses along the way: the shops, cafes and hotels as the map has them (`osm/signs.json`), and the
// big letters on the roofs (`LETTERING`). Plain letters of the game's own, never a company's mark. All of them painted
// into one texture and drawn as one mesh.

import { type BufferAttribute, CanvasTexture, FrontSide, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector2, Vector3 } from 'three';
import { MeshBuilder } from '../../gfx/builder';
import type { RGB } from '../../gfx/color';
import { canvas } from '../../gfx/textures';
import { STREET_Y } from '../geo';
import { LETTERING } from './looks';

/** What the script writes: name, x, z, the way the wall faces, how wide the sign may be; and the roofs' walls. */
export interface SignFile {
  signs: Array<[string, number, number, number, number, number]>;
  /** For each of `LETTERING`: the wall's two ends, the way it faces, and the height of its eaves and of the letters' foot. */
  letters: Array<[number, number, number, number, number, number, number]>;
}

const WIDE = 2048;
const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
/** Fascia boards, a few quiet colours, by the name. */
const BOARDS = [['#1f2a33', '#f4efe2'], ['#2d1f1c', '#ffe3b0'], ['#f0ece2', '#23262a'], ['#173a2e', '#f3ead2'], ['#3a1620', '#ffe9e0'], ['#20242c', '#cfe6ff']];

export class RealSigns {
  readonly mesh: Mesh;
  private readonly material: MeshBasicMaterial;
  /** The letters' vertices, and how far down the sheet each has itself painted as it is lit at night. */
  private readonly letters: { from: number; uv: BufferAttribute; down: number };
  private lit = false;

  /** @param naming what to paint for a name on the map, where that is not the name itself (`hunt/fiction.ts`). */
  constructor(file: SignFile, phone: boolean, naming: (name: string) => string = (name) => name) {
    const k = phone ? 0.5 : 1;
    const high = Math.ceil((file.signs.length / 5 + LETTERING.length + LETTERING.length + 4) / 8) * 8 * 64;
    const [c, g] = canvas(WIDE * k, high * k);
    g.scale(k, k);
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    const b = new MeshBuilder();
    let x = 0, y = 0;
    const cell = (w: number): [number, number] => {
      if (x + w > WIDE) { x = 0; y += 64; }
      const at: [number, number] = [x, y];
      x += w;
      return at;
    };
    const quad = (px: number, py: number, w: number, o: Vector2, along: Vector2, y0: number, wide: number, tall: number, paint: RGB) => {
      const v = (s: number, h: number) => new Vector3(o.x + along.x * s, h, o.y + along.y * s);
      const [u0, u1, v0, v1] = [(px + 1) / WIDE, (px + w - 1) / WIDE, 1 - (py + 63) / high, 1 - (py + 1) / high];
      b.quad(v(-wide / 2, y0), v(wide / 2, y0), v(wide / 2, y0 + tall), v(-wide / 2, y0 + tall), paint, { uvs: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] });
    };
    for (const [real, sx, sz, nx, nz, room] of file.signs) {
      const name = naming(real);
      g.font = `600 36px ${FONT}`;
      const w = Math.min(560, Math.ceil(g.measureText(name).width + 44));
      const [px, py] = cell(w);
      const [board, ink] = BOARDS[[...name].reduce((s, ch) => s + ch.charCodeAt(0), 0) % BOARDS.length];
      g.fillStyle = board;
      g.fillRect(px, py, w, 64);
      g.fillStyle = ink;
      g.fillText(name, px + w / 2, py + 34, w - 24);
      const wide = Math.min(room - 0.4, (0.78 * w) / 64), tall = (wide * 64) / w;
      quad(px, py, w, new Vector2(sx + nx * 0.12, sz + nz * 0.12), new Vector2(nz, -nx), STREET_Y + 3.05, wide, tall, [1, 1, 1]);
    }
    x = 0; y += 64;
    const from = b.vertexCount;
    const rows = LETTERING.length * 64;
    LETTERING.forEach((l, i) => {
      const [ax, az, bx, bz, nx, nz, eaves] = file.letters[i], letters = naming(l.text);
      g.font = `700 52px ${FONT}`;
      const w = Math.ceil(g.measureText(letters).width + 16);
      // By day as they are, and once more further down as they glow.
      const [px, py] = [0, y + i * 64];
      g.fillStyle = l.colour;
      g.fillText(letters, px + w / 2, py + 35);
      g.fillStyle = l.glow;
      g.fillText(letters, px + w / 2, py + rows + 35);
      const wide = Math.min((l.h * 1.25 * w) / 64, Math.hypot(bx - ax, bz - az) - 0.6), tall = (wide * 64) / w;
      const out = l.at === 'roof' ? 0.35 : 0.5;
      quad(px, py, w, new Vector2(ax + (bx - ax) * (l.along ?? 0.5) + nx * out, az + (bz - az) * (l.along ?? 0.5) + nz * out), new Vector2(nz, -nx), STREET_Y + (l.y ?? eaves + 0.15), wide, tall, [1, 1, 1]);
    });
    if (y + 2 * rows > high) throw new Error('The signs do not fit their sheet');
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.anisotropy = 8;
    this.material = new MeshBasicMaterial({ map: t, vertexColors: true, alphaTest: 0.35, side: FrontSide });
    const geo = b.build();
    geo.deleteAttribute('normal');
    this.letters = { from, uv: geo.getAttribute('uv') as BufferAttribute, down: rows / high };
    this.mesh = new Mesh(geo, this.material);
    this.mesh.name = 'real-signs';
  }

  /** @param light how bright the day is, 0 to 1: after dark the signs are lit from inside. */
  update(light: number): void {
    this.material.color.setScalar(0.85 + 0.35 * (1 - light));
    const lit = light < 0.5;
    if (lit === this.lit) return;
    this.lit = lit;
    const { from, uv, down } = this.letters;
    for (let i = from; i < uv.count; i++) uv.setY(i, uv.getY(i) + (lit ? -down : down));
    uv.needsUpdate = true;
  }
}
