// The evening's light, in the world's own materials. Everything built in the open is baked and unlit, one brightness
// for the whole night, so the pools under the lamps, the shops' spill on the pavement and the lit names on the walls come
// from a map of the light instead: a picture of the city from above, round the player, every lamp and sign drawn on it
// as a soft disc of its own colour. A small patch to the materials (`lit`) reads it, so ground, walls, trees, trams and
// people all take the same light for one texture lookup. The same patch writes how wet the ground is into the picture's
// alpha, which the wet streets are drawn from afterwards (`post.ts`).

import { CanvasTexture, Color, LinearFilter, NoColorSpace, Vector3, Vector4, type Material } from 'three';
import { STREET_Y, WATER_DOWN } from '../geo';
import { SHOP_ROW, ROWS } from '../real/sheet';
import { AIR, LIT_WINDOWS } from './style';

/** A light seen from above: where, how far it reaches, its colour, and how strong it is (1 is a street lamp). */
export interface CityLight { x: number; z: number; r: number; colour: number; power: number }

/** How wide a square of city the map covers, in meters, and how far the player walks before it is drawn again. */
const SPAN = 480;
const REDRAW = 60;
/** How far a street lamp reaches, which also tells it from the shops and the signs. */
export const LAMP_R = 15;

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
  /** 1 in the station's hall while the hunt is there: half its lamps out, and the same film. */
  uIndoor: { value: 0 },
  /** 1 for the hunt's rougher city (`?jakt`, not on phones): worn stone, dirt down the walls, bare trees. */
  uGrit: { value: 0 },
  /** Domkyrkan from above (x and z from, x and z to), and how much it is lit from below: 0 but in the hunt. */
  uChurch: { value: new Vector4() },
  uFlood: { value: 0 },
};

export const LIGHT_GLSL = /* glsl */ `
uniform float uEvening;
uniform float uWet;
uniform sampler2D uLightMap;
uniform vec3 uLightAt;
uniform vec3 uShade;
uniform vec3 uHorizon;
uniform float uGrit;
uniform vec4 uChurch;
uniform float uFlood;
varying vec3 vEve;
float eveHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float eveNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(eveHash(i), eveHash(i + vec2(1.0, 0.0)), f.x), mix(eveHash(i + vec2(0.0, 1.0)), eveHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** How far outside the church's plot a place is, in meters: 0 on it. */
float eveChurch() { vec2 q = max(uChurch.xy - vEve.xz, vEve.xz - uChurch.zw); return max(0.0, max(q.x, q.y)); }
/** The lamps' and signs' light at a place: full at the street, less higher up. */
vec3 eveLight() {
  vec2 at = (vEve.xz - uLightAt.xy) * uLightAt.z;
  vec2 edge = min(at, 1.0 - at);
  float inside = smoothstep(0.0, 0.06, min(edge.x, edge.y));
  float h = max(0.0, vEve.y - ${(STREET_Y + 3).toFixed(1)}) / 6.0;
  vec3 m = texture2D(uLightMap, clamp(at, 0.0, 1.0)).rgb;
  vec3 l = m * m * inside * 24.0 / (1.0 + h * h);
  // The hunt's lamps are old sodium ones, and there is not much else.
  l *= mix(vec3(1.0), vec3(1.55, 1.24, 0.84), uGrit);
  if (uFlood > 0.0) {
    // Lamps in the grass throw their light up its walls.
    float high = max(0.0, vEve.y - ${STREET_Y.toFixed(1)});
    l += vec3(2.7, 1.42, 0.62) * uFlood * exp(-eveChurch() * 0.55) * (0.10 + 0.90 * exp(-high / 9.0)) * smoothstep(0.05, 1.6, high);
  }
  // Where many lamps meet it levels off, rather than burning out.
  return l / (1.0 + dot(l, vec3(0.045)));
}
`;

/** What the hunt's city has more of: what the ground is laid with, dirt, and December's trees. */
const GRIT_GLSL = /* glsl */ `
float eveNear() { float d = length(vEve - cameraPosition) / 20.0; return 1.0 / (1.0 + d * d); }
/** Crowns without leaves: only what would be twigs is left of them. */
void eveBare(inout vec3 c) {
  if (uGrit < 0.5 || vEve.y < ${(STREET_Y + 1.9).toFixed(1)} || vEve.y > ${(STREET_Y + 13).toFixed(1)} || c.g < c.r * 1.25 || c.b > c.g * 0.62) return;
  vec3 p = vEve * 2.7;
  float a = eveNoise(p.xy + p.z * 0.7) + 0.5 * eveNoise(p.zy * 2.1 + p.x) - 0.75;
  float b = eveNoise(p.zy * 1.7 + 9.0 + p.x * 0.6) + 0.5 * eveNoise(p.xy * 3.4 + 4.0 + p.z) - 0.75;
  float twig = min(abs(a), abs(b));
  if (twig > 0.05) discard;
  // As dark as everything painted is at night.
  c = vec3(0.060, 0.046, 0.036) * mix(1.0, 0.12, uEvening);
}
/** Slabs on the pavements, grain and old repairs in the asphalt. Returns how much less it shines in the joints. */
float eveLaid(inout vec3 c, float light) {
  vec2 p = vEve.xz;
  float near = eveNear();
  c *= 1.0 + (eveHash(floor(p * 70.0)) - 0.5) * 0.5 * near;
  c *= 0.82 + 0.36 * eveNoise(p * 1.9) * (0.6 + 0.8 * eveNoise(p * 7.3));
  float slabs = smoothstep(0.12, 0.20, light * mix(1.0, 9.0, uEvening));
  vec2 q = p / vec2(0.70, 0.35);
  q.x += 0.5 * mod(floor(q.y), 2.0);
  vec2 off = 0.5 - abs(fract(q) - 0.5), wide = fwidth(q) + vec2(0.012, 0.024);
  float joint = max(1.0 - smoothstep(0.0, wide.x, off.x), 1.0 - smoothstep(0.0, wide.y, off.y)) * near * slabs;
  c *= (1.0 - 0.55 * joint) * mix(1.0, 0.86 + 0.28 * eveHash(floor(q) + 3.0), slabs * min(1.0, near * 2.0));
  return joint;
}
`;

/** How strong the lamps' light is a little way off, for telling which way it comes from. */
const LEVEL_GLSL = /* glsl */ `
varying vec3 vEveN;
varying vec3 vRest;
uniform float uBlood;
uniform float uDead;
uniform float uCoat;
uniform vec4 uCloth;
// Painted on once the folds have been told from the picture, or its edges would stand out as folds.
vec3 eveTint = vec3(1.0);
vec4 evePaint = vec4(0.0);
float eveLevel(vec2 off) {
  vec3 m = texture2D(uLightMap, clamp((vEve.xz + off - uLightAt.xy) * uLightAt.z, 0.0, 1.0)).rgb;
  return dot(m, vec3(0.333));
}
`;

/** What each kind of surface does with the light: a plain one, the open ground and what stands on it, the facades, or a
 * modelled person (`hunt/person.ts`), who is not baked and is shaded here. */
export type Kind = 'plain' | 'open' | 'facade' | 'figure';

/** The brightness everything painted keeps at night, before the lamps (as `rider.ts` has it for its figure). */
const NIGHT = 0.075;

const BODY: Record<Kind, string> = {
  figure: /* glsl */ `
{
  vec3 n = normalize(vEveN + 1e-6) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 eye = normalize(cameraPosition - vEve);
  // A thin thing's edge is reckoned a little outside it, where a painted colour may fall below nothing.
  vec3 cloth = max(outgoingLight, 0.0);
  // The weave and the folds are painted; what is painted dark lies deeper.
  float deep = sqrt(dot(cloth, vec3(0.333)));
  vec3 sx = dFdx(vEve), sy = dFdy(vEve), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1), rough = 0.020 / (1.0 + dot(vEve - cameraPosition, vEve - cameraPosition) * 0.012);
  n = normalize(abs(det) * n - sign(det) * rough * (dFdx(deep) * r1 + dFdy(deep) * r2) + n * 1e-9);
  cloth = mix(cloth * eveTint, evePaint.rgb, evePaint.a);
  // Blood soaks in from a wound at the head and the side, and in spots round about.
  float soak = eveNoise(vRest.xy * 9.0 + vRest.z * 5.0) * 0.6 + eveNoise(vRest.xy * 31.0 + vRest.z * 17.0) * 0.4;
  float hurt = max(1.0 - distance(vRest, vec3(0.07, 1.62, 0.08)) * 5.0, 1.0 - distance(vRest * vec3(1.0, 0.75, 1.0), vec3(0.14, 0.84, 0.1)) * 2.6);
  if (uDead > 0.0) {
    // Drained: the skin gone grey and a little green, the cloth soiled from the street up and worn through in places.
    float grey = dot(cloth, vec3(0.3, 0.55, 0.15));
    cloth = mix(cloth, vec3(0.86, 1.0, 0.84) * grey, 0.80 * uDead);
    float dirt = eveNoise(vRest.xy * 5.0 + vRest.z * 9.0) * 0.65 + eveNoise(vRest.xz * 23.0 + vRest.y * 14.0) * 0.35;
    cloth *= 1.0 - uDead * smoothstep(0.40, 0.72, dirt) * mix(0.75, 0.42, smoothstep(0.2, 1.5, vRest.y));
    // The eyes sunk in.
    vec2 socket = vec2(abs(vRest.x) - 0.033, vRest.y - 1.655);
    cloth *= 1.0 - uDead * 0.72 * smoothstep(0.030, 0.012, length(socket)) * step(0.03, vRest.z);
  }
  float soaked = 0.0;
  if (uCloth.x + uCloth.y > 0.01) {
    // Rain comes from above: the shoulders and the hems first. Skin only shines.
    float weave = 1.0;
#ifdef USE_MAP
    weave = 1.0 - step(0.5, vMapUv.x) * step(0.5, vMapUv.y);
#endif
    float down = uCloth.y * smoothstep(-0.05, 0.08, dot(vRest.xz, uCloth.zw)) * step(0.1, dot(uCloth.zw, uCloth.zw));
    float falls = max(smoothstep(1.05, 1.5, vRest.y), smoothstep(0.55, 0.05, vRest.y));
    soaked = clamp(max(uCloth.x * 1.5 - (1.0 - falls) * 0.55 - soak * 0.25 * (1.0 - uCloth.x), down * 1.1), 0.0, 1.0);
    cloth *= mix(1.0, 0.42, soaked * weave);
    // What the street leaves: grit and mud, in smears.
    float smear = down * smoothstep(0.30, 0.62, eveNoise(vRest.xy * vec2(13.0, 6.0) + vRest.z * 7.0) * 0.6 + eveNoise(vRest.xy * 47.0 + vRest.z * 29.0) * 0.4);
    cloth = mix(cloth, vec3(0.085, 0.066, 0.046), smear * 0.72);
  }
  float blood = smoothstep(0.0, 0.10, uBlood * (0.34 + max(hurt, 0.0) * 0.75) - soak * 0.62) * step(0.001, uBlood);
  cloth = mix(cloth, vec3(0.095, 0.003, 0.003), blood * (0.70 + 0.25 * soak));
  float up = 0.62 + 0.38 * n.y;
  vec3 day = cloth * (vec3(0.50, 0.54, 0.60) * up + vec3(0.62, 0.58, 0.50) * max(0.0, dot(n, normalize(vec3(0.45, 0.75, -0.35)))));
  // Where the lamps are is read off the map of their light: up its slope, and overhead.
  vec3 here = eveLight();
  vec2 slope = vec2(eveLevel(vec2(2.5, 0.0)) - eveLevel(vec2(-2.5, 0.0)), eveLevel(vec2(0.0, 2.5)) - eveLevel(vec2(0.0, -2.5)));
  float steep = length(slope);
  vec3 lamp = normalize(vec3(slope / max(steep, 0.02) * min(1.0, steep * 6.0) * 1.3, 0.85).xzy);
  float facing = dot(n, lamp);
  float lampOn = 0.22 + 1.05 * max(0.0, facing * 0.8 + 0.2);
  vec3 night = cloth * ${NIGHT} * (uShade * up * 2.7 + here * lampOn * 1.25);
  // Wet cloth, skin and blood catch the light behind them along the edge, and a highlight from the lamp.
  float edge = pow(clamp(1.0 - dot(n, eye), 0.0, 1.0), 3.5);
  float shine = pow(max(0.0, dot(n, normalize(lamp + eye))), mix(14.0, 60.0, blood));
  night += (here * 0.075 * (0.25 + 0.75 * max(0.0, dot(lamp, -eye) * 0.5 + 0.5)) + uHorizon * 0.42) * edge * (0.35 + 0.65 * uWet);
  // Folds of wet cloth: small, broken lights over the shoulders and down the sleeves.
  float fold = eveNoise(vRest.xy * vec2(26.0, 15.0) + vRest.z * 19.0);
  night += here * shine * ((0.012 + 0.045 * fold * fold) * (uWet + 1.4 * soaked) + blood * 0.03);
  // Oilskin: the whole coat mirrors the lamps, broken by the folds, with drops standing on it.
  float skin = uCoat * smoothstep(0.10, 0.32, cloth.r - cloth.b) * smoothstep(0.55, 0.85, cloth.g / max(cloth.r, 0.01));
  float drops = step(0.86, eveNoise(vRest.xy * 210.0 + vRest.z * 170.0));
  night += here * skin * uWet * (0.10 * pow(max(0.0, dot(n, normalize(lamp + eye))), 9.0) * (0.4 + fold) + 0.05 * drops * max(0.0, facing));
  // A lamp shines by itself, whatever lights the street.
  if (max(cloth.r, cloth.b) > 3.0) { day = cloth * 0.05; night = cloth * 0.075; }
  outgoingLight = mix(day, night, uEvening);
}`,
  plain: 'eveBare(outgoingLight);\noutgoingLight *= mix(vec3(1.0), uShade + eveLight(), uEvening);',
  open: /* glsl */ `
vec3 eveUp = normalize(cross(dFdx(vEve), dFdy(vEve)));
float eveFlat = step(0.92, abs(eveUp.y)) * step(vEve.y, ${(STREET_Y + 0.4).toFixed(2)});
// Painted on the ground it is told by its colour; laid down between its quays, by where it lies.
bool eveWater = eveFlat > 0.5 && ((outgoingLight.b > outgoingLight.r * 1.45 && vEve.y < ${(STREET_Y - 0.05).toFixed(2)}) || abs(vEve.y - ${(STREET_Y - WATER_DOWN).toFixed(2)}) < 0.04);
bool eveGrass = outgoingLight.g > outgoingLight.r * 1.18;
float eveLit = dot(outgoingLight, vec3(0.333)), eveJoint = 0.0;
if (uGrit > 0.5) {
  eveBare(outgoingLight);
  if (eveFlat > 0.5 && !eveWater) {
    if (eveGrass) outgoingLight *= vec3(0.78, 0.62, 0.6) * (0.55 + 0.9 * eveNoise(vEve.xz * 23.0) * eveNear() + 0.45 * eveNoise(vEve.xz * 1.3));
    else eveJoint = eveLaid(outgoingLight, eveLit);
  }
}
outgoingLight *= mix(vec3(1.0), uShade + eveLight(), uEvening);
if (eveWater) {
  outgoingLight = mix(outgoingLight, vec3(0.012, 0.016, 0.03), uEvening);
  eveGloss = 0.96 * uEvening;
} else if (eveFlat > 0.5 && !eveGrass) {
  // Wet stone is darker, and shines most where the water stands.
  float pools = smoothstep(0.42, 0.68, eveNoise(vEve.xz * 0.23) * 0.65 + eveNoise(vEve.xz * 0.9) * 0.35);
  outgoingLight *= mix(1.0, mix(0.62, 0.38, pools), uWet);
  eveGloss = mix(0.4, 0.92, pools) * uWet * (1.0 - 0.6 * eveJoint);
}`,
  facade: /* glsl */ `
{
  vec4 sheet = texture2D(map, vMapUv);
  float glass = sheet.a;
  float shop = step(${(SHOP_ROW / ROWS).toFixed(5)}, vMapUv.y);
  float up = vEve.y - ${STREET_Y.toFixed(1)}, along = vEve.x * 0.8 + vEve.z;
  if (uGrit > 0.5) {
    // Rain has run down the walls for a hundred years, and the street has splashed them from below.
    float runs = eveNoise(vec2(along * 2.3, up * 0.16)) * 0.6 + eveNoise(vec2(along * 7.1, up * 0.4)) * 0.4;
    outgoingLight *= (0.62 + 0.62 * runs) * mix(0.55, 1.0, smoothstep(0.0, 1.5, up)) * (1.0 + (eveNoise(vec2(along, up) * 19.0) - 0.5) * 0.4 * eveNear());
  }
  vec3 wall = outgoingLight * mix(vec3(1.0), uShade + eveLight(), uEvening);
  // By day, and in a dark room, the glass shows the sky.
  vec3 dark = mix(vec3(0.05, 0.06, 0.075), uHorizon * 0.22 + eveLight() * 0.012, uEvening);
  // Every storey is laid from a bay of its own (houses.ts), so the bay alone tells one window from another.
  vec2 cell = vec2(floor(vMapUv.x * 4.0), floor(vMapUv.y * ${ROWS.toFixed(1)}));
  float who = eveHash(cell);
  float on = mix(step(who, ${LIT_WINDOWS.toFixed(2)}), 1.0, shop);
  float nave = uFlood > 0.0 ? uFlood * (1.0 - shop) * step(eveChurch(), 0.0) : 0.0;
  // Nobody lives in a church: candles behind some of the panes low down, and the rest dark.
  on = mix(on, step(who, 0.45) * step(up, 7.0), nave);
  float tone = eveHash(cell + 7.3);
  vec3 bulb = mix(vec3(1.0, 0.62, 0.3), vec3(0.95, 0.85, 0.78), tone * tone);
  if (tone > 0.93) bulb = vec3(0.45, 0.6, 1.0);
  bulb = mix(bulb * (0.55 + 0.9 * eveHash(cell + 3.1)), vec3(0.82), shop);
  bulb = mix(bulb, vec3(0.30, 0.125, 0.035) * (0.55 + 0.6 * eveNoise(vec2(along * 1.7, up * 1.3))), nave);
  // By day a shop's lamps still show a little.
  float level = max(uEvening, shop * 0.35);
  // A shop is brightest under its ceiling lamps and dimmer toward the floor.
  float down = fract(vMapUv.y * ${ROWS.toFixed(1)});
  vec3 glow = sheet.rgb * bulb * level * mix(1.0, 0.45 + down * 0.9, shop);
  // Real shops are lit from above and unevenly, and the panes are not clean.
  if (uGrit > 0.5) glow *= mix(vec3(0.95), vec3(0.52, 0.40, 0.26), shop) * (0.72 + 0.5 * eveNoise(vec2(along * 0.9, up * 0.8 + 40.0))) * mix(1.0, 0.55 + 0.6 * down, shop);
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
      .replace('#include <common>', `#include <common>\nvarying vec3 vEve;${kind === 'figure' ? '\nvarying vec3 vEveN;\nvarying vec3 vRest;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
{
  vec4 eve = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  eve = instanceMatrix * eve;
#endif
  vEve = (modelMatrix * eve).xyz;
${kind === 'figure' ? `#ifdef USE_SKINNING
  vEveN = mat3(modelMatrix) * objectNormal;
#elif defined(USE_INSTANCING)
  vEveN = mat3(modelMatrix) * mat3(instanceMatrix) * normal;
#else
  vEveN = mat3(modelMatrix) * normal;
#endif
  vRest = position;` : ''}
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LIGHT_GLSL}${kind === 'figure' ? LEVEL_GLSL : GRIT_GLSL}`)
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

  /** How lit a place is, as the eye takes it: 0 in the dark, 1 under a street lamp. */
  levelAt(x: number, z: number): number {
    let sum = 0;
    for (const set of this.sets) for (const l of set) {
      const d = Math.hypot(l.x - x, l.z - z) / l.r;
      if (d < 1) sum += l.power * (1 - d) ** 1.25;
    }
    return Math.min(1, sum);
  }

  /** The street lamp that lights a place most, and what it gives there; null where none reaches. */
  lampAt(x: number, z: number): { x: number; z: number; level: number } | null {
    let best: CityLight | null = null, level = 0.04;
    for (const set of this.sets) for (const l of set) {
      if (l.r !== LAMP_R) continue;
      const d = Math.hypot(l.x - x, l.z - z) / l.r;
      if (d >= 1) continue;
      const here = l.power * (1 - d) ** 1.25;
      if (here > level) { level = here; best = l; }
    }
    return best && { x: best.x, z: best.z, level };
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

