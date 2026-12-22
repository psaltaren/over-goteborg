// The neon signs of `style.ts`: painted once into one texture and drawn as one mesh, whatever their number. Each throws
// its colour on the street and the wall behind it through the light map.

import { BufferAttribute, CanvasTexture, FrontSide, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector3 } from 'three';
import { MeshBuilder } from '../../gfx/builder';
import { canvas } from '../../gfx/textures';
import { STREET_Y } from '../geo';
import type { CityLight, LightMap } from './light';
import { SIGNS, type NeonSign } from './style';

const WIDE = 2048;
/** Each kind's box on the sheet in pixels, and its height on the wall in meters (a blade's its width). */
const LEVEL = 4.4;

const hex = (c: string) => Number.parseInt(c.slice(1), 16);

/** One sign, painted in a box `w` by `h`: a dark board (none on a roof), the frame, and the letters as lit tubes. */
function paint(g: CanvasRenderingContext2D, sign: NeonSign, x: number, y: number, w: number, h: number): void {
  const tube = (draw: () => void, colour: string, width: number) => {
    g.lineJoin = g.lineCap = 'round';
    g.shadowColor = g.strokeStyle = colour;
    for (const blur of [26, 10]) { g.shadowBlur = blur; g.lineWidth = width; draw(); }
    g.shadowBlur = 0;
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.lineWidth = width * 0.34;
    draw();
  };
  g.save();
  g.translate(x, y);
  const m = 22;
  if (sign.kind !== 'roof') {
    g.fillStyle = 'rgba(10,9,16,0.94)';
    g.beginPath(); g.roundRect(m - 8, m - 8, w - 2 * m + 16, h - 2 * m + 16, 16); g.fill();
    tube(() => { g.beginPath(); g.roundRect(m, m, w - 2 * m, h - 2 * m, 12); g.stroke(); }, sign.accent, 4);
  } else {
    // The scaffold the letters stand on.
    g.strokeStyle = 'rgba(12,11,18,0.95)';
    g.lineWidth = 5;
    for (let k = 0.04; k < 1; k += 0.115) { g.beginPath(); g.moveTo(w * k, h * 0.2); g.lineTo(w * k, h); g.stroke(); }
    for (const k of [0.32, 0.72]) { g.beginPath(); g.moveTo(10, h * k); g.lineTo(w - 10, h * k); g.stroke(); }
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (sign.kind === 'blade') {
    const letters = [...sign.text], step = (h - 2 * m - 20) / letters.length;
    g.font = `800 ${Math.min(step * 0.9, w * 0.62)}px "Avenir Next", "Segoe UI", system-ui, sans-serif`;
    letters.forEach((c, i) => tube(() => g.strokeText(c, w / 2, m + 10 + step * (i + 0.5)), sign.colour, 7));
  } else {
    g.font = `800 ${h * (sign.kind === 'roof' ? 0.62 : 0.5)}px "Avenir Next", "Segoe UI", system-ui, sans-serif`;
    tube(() => g.strokeText(sign.text, w / 2, h * (sign.kind === 'roof' ? 0.46 : 0.53), w - 70), sign.colour, sign.kind === 'roof' ? 11 : 7);
  }
  g.restore();
}

export class Neon {
  readonly mesh: Mesh;
  private readonly material: MeshBasicMaterial;
  private readonly colours: BufferAttribute;
  /** Which vertices are whose, for the ones that flicker. */
  private readonly flickering: Array<{ from: number; to: number; level: number }> = [];

  constructor(map: LightMap) {
    const [c, g] = canvas(WIDE, WIDE);
    const b = new MeshBuilder();
    const lights: CityLight[] = [];
    // Shelves: the lying signs in rows, then the blades side by side.
    let x = 0, y = 0, shelf = 0;
    const box = (w: number, h: number): [number, number] => {
      if (x + w > WIDE) { x = 0; y += shelf; shelf = 0; }
      const at: [number, number] = [x, y];
      x += w;
      shelf = Math.max(shelf, h);
      return at;
    };
    for (const sign of [...SIGNS].sort((p, q) => Number(p.kind === 'blade') - Number(q.kind === 'blade'))) {
      const n = [...sign.text].length;
      const [w, h] = sign.kind === 'blade' ? [170, 70 + n * 112] : [Math.min(WIDE, 90 + n * (sign.kind === 'roof' ? 130 : 96)), sign.kind === 'roof' ? 230 : 190];
      const [px, py] = box(w, h);
      paint(g, sign, px, py, w, h);
      const [u0, u1, v1, v0] = [px / WIDE, (px + w) / WIDE, 1 - py / WIDE, 1 - (py + h) / WIDE];
      const [sx, sz, nx, nz, top] = sign.at;
      // Along the wall, to the right of someone facing it.
      const [rx, rz] = [nz, -nx];
      const from = b.vertexCount;
      const quad = (o: [number, number], d: [number, number], y0: number, y1: number, half: number) => {
        const v = (k: number, h0: number) => new Vector3(o[0] + d[0] * k * half, h0, o[1] + d[1] * k * half);
        b.quad(v(-1, y0), v(1, y0), v(1, y1), v(-1, y1), [1, 1, 1], { uvs: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] });
      };
      if (sign.kind === 'blade') {
        const wide = 1.35, tall = (wide * h) / w;
        const o: [number, number] = [sx + nx * (wide / 2 + 0.15), sz + nz * (wide / 2 + 0.15)];
        const y0 = STREET_Y + LEVEL;
        quad([o[0] + rx * 0.05, o[1] + rz * 0.05], [-nx, -nz], y0, y0 + tall, wide / 2);
        quad([o[0] - rx * 0.05, o[1] - rz * 0.05], [nx, nz], y0, y0 + tall, wide / 2);
        lights.push({ x: sx + nx * 2.5, z: sz + nz * 2.5, r: 13, colour: hex(sign.colour), power: 1 });
      } else {
        const tall = sign.kind === 'roof' ? 4.4 : 1.9, wide = (tall * w) / h;
        const y0 = sign.kind === 'roof' ? STREET_Y + top + 0.1 : STREET_Y + LEVEL - 0.3;
        const out = sign.kind === 'roof' ? -0.6 : 0.3;
        quad([sx + nx * out, sz + nz * out], [rx, rz], y0, y0 + tall, wide / 2);
        lights.push({ x: sx + nx * 3, z: sz + nz * 3, r: sign.kind === 'roof' ? 20 : 14, colour: hex(sign.colour), power: sign.kind === 'roof' ? 0.6 : 1.1 });
      }
      if (sign.flickers) this.flickering.push({ from, to: b.vertexCount, level: 1 });
    }
    if (y + shelf > WIDE) throw new Error('The neon signs do not fit their sheet');
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.anisotropy = 8;
    this.material = new MeshBasicMaterial({ map: t, vertexColors: true, transparent: true, depthWrite: false, side: FrontSide });
    const geo = b.build();
    geo.deleteAttribute('normal');
    this.colours = geo.getAttribute('color') as BufferAttribute;
    this.mesh = new Mesh(geo, this.material);
    this.mesh.name = 'evening-neon';
    this.mesh.renderOrder = 4;
    map.add(lights);
  }

  /** @param level how far into the evening it is; `still` for no flicker. */
  update(time: number, level: number, still: boolean): void {
    this.mesh.visible = level > 0.02;
    this.material.color.setScalar(0.25 + 2.1 * level);
    this.flickering.forEach((f, i) => {
      // Mostly steady, with a short stutter now and then: never more than three blinks a second.
      const beat = Math.floor(time * 6 + i * 11), spell = Math.floor(time / 9 + i * 0.37);
      const on = still || spell % 2 === 0 || time % 9 > 1.4 || beat % 2 === 0;
      const to = on ? 1 : 0.35;
      if (to === f.level) return;
      f.level = to;
      for (let v = f.from; v < f.to; v++) this.colours.setXYZ(v, to, to, to);
      this.colours.needsUpdate = true;
    });
  }
}
