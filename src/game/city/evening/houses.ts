// The houses in the evening look: each a style of its own (`style.ts`), its storeys laid whole from the facade sheet
// (`sheet.ts`), shops along the street, a cornice at the top, and the light the shops and the lamps throw. One for
// each square of city, handed to Joel's street builder as its `look`.

import { AdditiveBlending, DoubleSide, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { hash01 } from '../../clock';
import { MeshBuilder } from '../../gfx/builder';
import { rgb, scale } from '../../gfx/color';
import type { Section } from '../../world/section';
import type { StreetLook, StreetWall } from '../../world/streetOsm';
import { LAMP_R, type CityLight, type LightMap } from './light';
import { BAY, facadeSheet, rowOf, SHOP_ROW } from '../real/sheet';
import { AIR, FACADES, SHOPS } from './style';

/** The shops' storey, and a shop's width as near as the wall allows. */
const SHOP_H = 3.8;
const SHOP_W = 6.6;
const STOREY = 3.3;
/** The shops; the last on the sheet is a stairwell, for short walls and between shops. */
const NAMED = SHOPS.findIndex((s) => s.goods === 'lobby');
/** The cone of light in the wet air under a lamp. */
const BEAM = { top: 5.1, r0: 0.25, r1: 3.1, sides: 7, strength: 0.013 };

let beams: MeshBasicMaterial | null = null;
/** Shared by every square's beams. Its brightness follows the evening (`Evening.update`); no fog, whose colour would be added too and leave white tents on the horizon. */
export function beamMaterial(): MeshBasicMaterial {
  return (beams ??= new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, forceSinglePass: true, fog: false }));
}

/** The style a house has: by chance, among those that suit its height. */
export function styleOf(height: number, chance: number): number {
  const suits = FACADES.map((f) => (height >= f.from && height <= f.to ? f.weight : 0));
  let left = chance * suits.reduce((a, b) => a + b, 0);
  for (let i = 0; i < suits.length; i++) if (suits[i] && (left -= suits[i]) <= 0) return i;
  return FACADES.findIndex((f) => f.id === 'plaster');
}

export class EveningHouses implements StreetLook {
  private readonly lights: CityLight[] = [];
  private readonly beams = new MeshBuilder();

  constructor(private readonly seed: number, private readonly map: LightMap) {}

  wall(s: Section, w: StreetWall): void {
    const { a: p, b: q, n, len, y, top } = w;
    const b = s.artLayer(facadeSheet());
    const chance = (salt: number, k = 0) => hash01(this.seed * 7919 + w.house * 131 + k, salt);
    const height = top - y;
    const style = styleOf(height, chance(801));
    const colours = FACADES[style].colours;
    const colour = rgb(w.colour ?? colours[Math.floor(chance(802) * colours.length)]);
    const at = (t: number, h: number, out = 0) => new Vector3(p.x + ((q.x - p.x) * t) / len + n.x * out, h, p.y + ((q.y - p.y) * t) / len + n.y * out);
    const lay = (t0: number, t1: number, y0: number, y1: number, u0: number, u1: number, row: number, paint: ReturnType<typeof rgb>) => {
      const [v0, v1] = rowOf(row);
      b.quad(at(t0, y0), at(t1, y0), at(t1, y1), at(t0, y1), paint, { uvs: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] });
    };
    const k = w.side * 37;
    let from = y - 0.02;
    // Down below the paving, so no gap shows where the ground lies lower.
    s.lit.quad(at(0, y - 0.5), at(len, y - 0.5), at(len, from), at(0, from), rgb(0x3c3a38));
    if (!w.pitched && height > 7) {
      const shops = Math.max(1, Math.round(len / SHOP_W));
      for (let m = 0; m < shops; m++) {
        const [t0, t1] = [(len * m) / shops, (len * (m + 1)) / shops];
        const pick = len < 4 || chance(803, k + m) < 0.22 ? NAMED : Math.floor(chance(804, k + m) * NAMED);
        const u = (pick % 2) / 2;
        // A narrow wall shows as much of the shop as fits.
        const shown = Math.min(1, (t1 - t0) / 5) / 2;
        lay(t0, t1, from, y + SHOP_H, u + (0.5 - shown) / 2, u + (0.5 + shown) / 2, SHOP_ROW + Math.floor(pick / 2), [0.85, 0.85, 0.85]);
        if (len >= 4) {
          const c = at((t0 + t1) / 2, y, 1.6);
          this.lights.push({ x: c.x, z: c.z, r: 6.5, colour: AIR.shop, power: pick === NAMED ? 0.35 : 0.6 });
        }
      }
      from = y + SHOP_H;
    }
    const storeys = Math.max(1, Math.round((top - from) / STOREY));
    const bays = Math.max(1, Math.round(len / BAY));
    for (let j = 0; j < storeys; j++) {
      // Each storey from a bay of its own, whole turns of the sheet apart, so its windows light by themselves.
      const u0 = Math.floor(chance(805, k + j) * 90);
      const [y0, y1] = [from + ((top - from) * j) / storeys, from + ((top - from) * (j + 1)) / storeys];
      // A sliver of a wall is bare: the pier between two windows.
      if (len < 1.6) lay(0, len, y0, y1, u0, u0 + 0.02, style, colour);
      else lay(0, len, y0, y1, u0, u0 + bays / 4, style, colour);
    }
    // The cornice.
    if (!w.pitched && len > 1.6) {
      const [o, h] = [0.38, 0.55];
      const paint = scale(colour, 0.92);
      s.lit.quad(at(0, top - h, o), at(len, top - h, o), at(len, top + 0.15, o), at(0, top + 0.15, o), paint);
      s.lit.quad(at(0, top - h - 0.25), at(len, top - h - 0.25), at(len, top - h, o), at(0, top - h, o), scale(paint, 0.55));
    }
  }

  lamp(_s: Section, x: number, y: number, z: number): void {
    this.lights.push({ x, z, r: LAMP_R, colour: AIR.lamp, power: 1 });
    const { top, r0, r1, sides, strength } = BEAM;
    const [bright, none] = [scale(rgb(AIR.lamp), strength), [0, 0, 0] as [number, number, number]];
    // One within the other, so the edge is soft.
    for (const part of [1, 0.72, 0.45]) for (let i = 0; i < sides; i++) {
      const [c0, s0, c1, s1] = [i, i + 1].flatMap((k) => [Math.cos((k / sides) * Math.PI * 2), Math.sin((k / sides) * Math.PI * 2)]);
      this.beams.quad(new Vector3(x + c0 * r1 * part, y + 0.3, z + s0 * r1 * part), new Vector3(x + c1 * r1 * part, y + 0.3, z + s1 * r1 * part), new Vector3(x + c1 * r0, y + top, z + s1 * r0), new Vector3(x + c0 * r0, y + top, z + s0 * r0), none, { colors: [none, none, bright, bright] });
    }
  }

  /** A real house's shop window (`real/build.ts`), as light on the pavement. */
  shop(x: number, z: number): void {
    this.lights.push({ x, z, r: 6.5, colour: AIR.shop, power: 0.55 });
  }

  /** The square's lights onto the map, and its beams into the section; returns what puts them out again. */
  finish(s: Section): () => void {
    if (this.beams.vertexCount) {
      const geo = this.beams.build();
      geo.deleteAttribute('normal');
      const mesh = new Mesh(geo, beamMaterial());
      mesh.name = 'evening-beams';
      mesh.renderOrder = 3;
      s.extras.add(mesh);
    }
    return this.map.add(this.lights);
  }
}
