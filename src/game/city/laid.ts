// What the halls under and over Västlänken's platforms are laid with (`underground.ts`, `grandCentral.ts`): faces turned
// the right way, a pane of glass, and signs in an atlas.

import { CanvasTexture, DoubleSide, MeshBasicMaterial, SRGBColorSpace, Vector3, type Texture } from 'three';
import type { MeshBuilder, Paint } from '../gfx/builder';
import { rgb } from '../gfx/color';
import { FONT, fitText } from '../gfx/signs';

let glassMaterial: MeshBasicMaterial | null = null;
export const glass = () => (glassMaterial ??= new MeshBasicMaterial({ color: 0xcfe3e6, transparent: true, opacity: 0.16, depthWrite: false, side: DoubleSide }));

export const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const ab = new Vector3();
const ad = new Vector3();

/** A quad facing `facing` (its corners in either order round it), split into cells for the baked light. */
export function face(b: MeshBuilder, a: Vector3, c1: Vector3, c2: Vector3, d: Vector3, facing: Vector3, paint: Paint, cell = 3): void {
  const n = ab.subVectors(c1, a).cross(ad.subVectors(d, a));
  if (n.dot(facing) < 0) b.gridQuad(a, d, c2, c1, paint, cell);
  else b.gridQuad(a, c1, c2, d, paint, cell);
}

export const UP = v(0, 1, 0), DOWN = v(0, -1, 0);

/** The signs of a part, drawn into an atlas of its own: a row each, white or yellow on black, or a green exit sign. */
export class Signs {
  readonly texture: Texture;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly rows: string[] = [];

  constructor(private readonly count: number) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 64 * count;
    this.ctx = canvas.getContext('2d')!;
    this.texture = new CanvasTexture(canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  /** A row with `text`: on black, white (or `color`), with a yellow mark (an arrow, a letter) before it, or a green exit. */
  row(text: string, kind: 'plain' | 'yellow' | 'exit' | 'notice' = 'plain'): number {
    const key = `${kind}|${text}`;
    const at = this.rows.indexOf(key);
    if (at >= 0) return at;
    const row = this.rows.length;
    if (row >= this.count) throw new Error('Signs: the atlas is full');
    this.rows.push(key);
    const { ctx } = this;
    const y = row * 64;
    ctx.fillStyle = kind === 'exit' ? '#14864a' : kind === 'notice' ? '#f2efe6' : '#141516';
    ctx.fillRect(0, y, 512, 64);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = kind === 'notice' ? '#1b1c1e' : kind === 'yellow' ? '#f5c518' : '#ffffff';
    fitText(ctx, text, 488, 700, 36, FONT);
    ctx.fillText(text, 256, y + 33);
    this.texture.needsUpdate = true;
    return row;
  }

  /** A sign `w` by `h` meters, its middle at `at`, facing `facing` (horizontal), showing row `row`; both sides with `two`. */
  put(layer: MeshBuilder, at: Vector3, facing: Vector3, w: number, h: number, row: number, two = false): void {
    // Looking at its face (against `facing`), the text runs to the right: x's way for a sign that faces +z.
    const right = v(facing.z, 0, -facing.x).normalize().multiplyScalar(w / 2);
    const up = v(0, h / 2, 0);
    const v0 = 1 - (row + 1) / this.count, v1 = 1 - row / this.count;
    const a = at.clone().sub(right).sub(up), b = at.clone().add(right).sub(up), c = at.clone().add(right).add(up), d = at.clone().sub(right).add(up);
    const lift = facing.clone().normalize().multiplyScalar(0.01);
    for (const [side, push] of two ? [[1, lift], [-1, lift.clone().negate()]] as const : [[1, lift]] as const) {
      const [p, q, r, s] = [a, b, c, d].map((x) => x.clone().add(push));
      // Seen from the front the text reads left to right; from behind, the back's own copy does too.
      if (side > 0) {
        layer.tri(p, q, r, rgb(0xffffff), { uvs: [[0, v0], [1, v0], [1, v1]] });
        layer.tri(p, r, s, rgb(0xffffff), { uvs: [[0, v0], [1, v1], [0, v1]] });
      } else {
        layer.tri(q, p, s, rgb(0xffffff), { uvs: [[0, v0], [1, v0], [1, v1]] });
        layer.tri(q, s, r, rgb(0xffffff), { uvs: [[0, v0], [1, v1], [0, v1]] });
      }
    }
  }
}
