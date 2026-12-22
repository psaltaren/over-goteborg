// The evening's light, in the world's own materials. Everything built in the open is baked and unlit, one brightness
// for the whole night, so the pools under the lamps, the shops' spill on the pavement and the lit names on the walls come
// from a map of the light instead: a picture of the city from above, round the player, every lamp and sign drawn on it
// as a soft disc of its own colour. A small patch to the materials (`lit`) reads it, so ground, walls, trees, trams and
// people all take the same light for one texture lookup. The same patch writes how wet the ground is into the picture's
// alpha, which the wet streets are drawn from afterwards (`post.ts`).

import { CanvasTexture, Color, LinearFilter, NoColorSpace, Vector3, type Material } from 'three';
import { STREET_Y } from '../geo';
import { SHOP_ROW, ROWS } from '../real/sheet';
import { AIR, LIT_WINDOWS } from './style';

/** A light seen from above: where, how far it reaches, its colour, and how strong it is (1 is a street lamp). */
export interface CityLight { x: number; z: number; r: number; colour: number; power: number }

/** How wide a square of city the map covers, in meters, and how far the player walks before it is drawn again. */
const SPAN = 480;
const REDRAW = 60;

export const uniforms = {
  /** How far into the evening it is, 0 by day to 1. */
  uEvening: { value: 0 },
  /** How wet the streets are, 0 to 1. */
  uWet: { value: 0 },
  uLightMap: { value: null as CanvasTexture | null },
  /** The map's corner (x, z), and one over its span. */
  uLightAt: { value: new Vector3(0, 0, 1 / SPAN) },
  uShade: { value: new Vector3(...AIR.shade) },
  uHorizon: { value: new Color(AIR.horizon) },
  uTime: { value: 0 },
};

const HEAD = /* glsl */ `
uniform float uEvening;
uniform float uWet;
uniform sampler2D uLightMap;
uniform vec3 uLightAt;
uniform vec3 uShade;
uniform vec3 uHorizon;
varying vec3 vEve;
float eveHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float eveNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(eveHash(i), eveHash(i + vec2(1.0, 0.0)), f.x), mix(eveHash(i + vec2(0.0, 1.0)), eveHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** The lamps' and signs' light at a place: full at the street, less higher up. */
vec3 eveLight() {
  vec2 at = (vEve.xz - uLightAt.xy) * uLightAt.z;
  vec2 edge = min(at, 1.0 - at);
  float inside = smoothstep(0.0, 0.06, min(edge.x, edge.y));
  float h = max(0.0, vEve.y - ${(STREET_Y + 3).toFixed(1)}) / 6.0;
  vec3 m = texture2D(uLightMap, clamp(at, 0.0, 1.0)).rgb;
  vec3 l = m * m * inside * 24.0 / (1.0 + h * h);
  // Where many lamps meet it levels off, rather than burning out.
  return l / (1.0 + dot(l, vec3(0.045)));
}
`;

/** What each kind of surface does with the light: a plain one, the open ground and what stands on it, or the facades. */
export type Kind = 'plain' | 'open' | 'facade';

const BODY: Record<Kind, string> = {
  plain: 'outgoingLight *= mix(vec3(1.0), uShade + eveLight(), uEvening);',
  open: /* glsl */ `
vec3 eveUp = normalize(cross(dFdx(vEve), dFdy(vEve)));
float eveFlat = step(0.92, abs(eveUp.y)) * step(vEve.y, ${(STREET_Y + 0.4).toFixed(2)});
bool eveWater = eveFlat > 0.5 && outgoingLight.b > outgoingLight.r * 1.45 && vEve.y < ${(STREET_Y - 0.05).toFixed(2)};
bool eveGrass = outgoingLight.g > outgoingLight.r * 1.18;
outgoingLight *= mix(vec3(1.0), uShade + eveLight(), uEvening);
if (eveWater) {
  outgoingLight = mix(outgoingLight, vec3(0.012, 0.016, 0.03), uEvening);
  eveGloss = 0.96 * uEvening;
} else if (eveFlat > 0.5 && !eveGrass) {
  // Wet stone is darker, and shines most where the water stands.
  float pools = smoothstep(0.42, 0.68, eveNoise(vEve.xz * 0.23) * 0.65 + eveNoise(vEve.xz * 0.9) * 0.35);
  outgoingLight *= mix(1.0, mix(0.62, 0.38, pools), uWet);
  eveGloss = mix(0.4, 0.92, pools) * uWet;
}`,
  facade: /* glsl */ `
{
  vec4 sheet = texture2D(map, vMapUv);
  float glass = sheet.a;
  float shop = step(${(SHOP_ROW / ROWS).toFixed(5)}, vMapUv.y);
  vec3 wall = outgoingLight * mix(vec3(1.0), uShade + eveLight(), uEvening);
  // By day, and in a dark room, the glass shows the sky.
  vec3 dark = mix(vec3(0.05, 0.06, 0.075), uHorizon * 0.22 + eveLight() * 0.012, uEvening);
  // Every storey is laid from a bay of its own (houses.ts), so the bay alone tells one window from another.
  vec2 cell = vec2(floor(vMapUv.x * 4.0), floor(vMapUv.y * ${ROWS.toFixed(1)}));
  float who = eveHash(cell);
  float on = mix(step(who, ${LIT_WINDOWS.toFixed(2)}), 1.0, shop);
  float tone = eveHash(cell + 7.3);
  vec3 bulb = mix(vec3(1.0, 0.62, 0.3), vec3(0.95, 0.85, 0.78), tone * tone);
  if (tone > 0.93) bulb = vec3(0.45, 0.6, 1.0);
  bulb = mix(bulb * (0.55 + 0.9 * eveHash(cell + 3.1)), vec3(0.82), shop);
  // By day a shop's lamps still show a little.
  float level = max(uEvening, shop * 0.35);
  // A shop is brightest under its ceiling lamps and dimmer toward the floor.
  float down = fract(vMapUv.y * ${ROWS.toFixed(1)});
  vec3 glow = sheet.rgb * bulb * level * mix(1.0, 0.45 + down * 0.9, shop);
  outgoingLight = mix(wall, mix(dark, glow + dark * 0.4, on), glass);
}`,
};

const done = new WeakSet<Material>();

/** Makes a material take the evening's light. Chains on whatever patch it has already. Idempotent. */
export function lit<T extends Material>(material: T, kind: Kind): T {
  if (done.has(material)) return material;
  done.add(material);
  const before = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEve;')
      .replace('#include <project_vertex>', `#include <project_vertex>
{
  vec4 eve = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  eve = instanceMatrix * eve;
#endif
  vEve = (modelMatrix * eve).xyz;
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}`)
      .replace('void main() {', 'void main() {\n  float eveGloss = 0.0;')
      .replace('#include <opaque_fragment>', `${BODY[kind]}\n#include <opaque_fragment>`)
      // How much it mirrors goes in the alpha: 1 is not at all, as everything else drawn leaves it.
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = 1.0 - eveGloss;');
  };
  material.customProgramCacheKey = () => `${key}|evening-${kind}`;
  return material;
}

/** The map of the light, drawn again as squares of city come and go and the player moves on. */
export class LightMap {
  private readonly canvas = document.createElement('canvas');
  private readonly texture: CanvasTexture;
  private readonly sets = new Set<CityLight[]>();
  private readonly discs = new Map<number, HTMLCanvasElement>();
  private at: [number, number] = [Number.NaN, Number.NaN];
  private stale = true;

  /** @param size the map's side in pixels: fewer on a phone. */
  constructor(private readonly size: number) {
    this.canvas.width = this.canvas.height = size;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = NoColorSpace;
    this.texture.flipY = false;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
    uniforms.uLightMap.value = this.texture;
  }

  /** Lights to show, until the function returned is called. */
  add(lights: CityLight[]): () => void {
    this.sets.add(lights);
    this.stale = true;
    return () => {
      this.sets.delete(lights);
      this.stale = true;
    };
  }

  /** How many lights there are now, for the leak check. */
  get count(): number {
    let n = 0;
    for (const s of this.sets) n += s.length;
    return n;
  }

  /** A soft disc of one colour, kept: there are only a handful. */
  private disc(colour: number): HTMLCanvasElement {
    let d = this.discs.get(colour);
    if (!d) {
      d = document.createElement('canvas');
      d.width = d.height = 64;
      const g = d.getContext('2d')!;
      const c = `${(colour >> 16) & 255},${(colour >> 8) & 255},${colour & 255}`;
      const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      // The map holds the square root of the light, so its eight bits reach both the pool's middle and its faint edge.
      for (let i = 0; i <= 8; i++) fade.addColorStop(i / 8, `rgba(${c},${(1 - i / 8) ** 1.25})`);
      g.fillStyle = fade;
      g.fillRect(0, 0, 64, 64);
      this.discs.set(colour, d);
    }
    return d;
  }

  update(x: number, z: number): void {
    if (!this.stale && Math.hypot(x - this.at[0], z - this.at[1]) < REDRAW) return;
    this.stale = false;
    this.at = [x, z];
    const x0 = x - SPAN / 2, z0 = z - SPAN / 2, k = this.size / SPAN;
    uniforms.uLightAt.value.set(x0, z0, 1 / SPAN);
    const g = this.canvas.getContext('2d')!;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = '#000';
    g.fillRect(0, 0, this.size, this.size);
    g.globalCompositeOperation = 'lighter';
    for (const set of this.sets) for (const l of set) {
      const px = (l.x - x0) * k, pz = (l.z - z0) * k, r = l.r * k;
      if (px < -r || pz < -r || px > this.size + r || pz > this.size + r) continue;
      g.globalAlpha = Math.min(1, l.power * 0.36);
      g.drawImage(this.disc(l.colour), px - r, pz - r, r * 2, r * 2);
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.sets.clear();
    this.texture.dispose();
  }
}

