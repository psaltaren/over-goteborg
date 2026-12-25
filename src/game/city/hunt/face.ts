// A living face on a figure that was modelled with none to move: the eyes blink and look at things, the brows and the
// mouth show how one feels, and the head turns after the eyes. The figures have no joints for it, so it is all done as
// they are drawn, from where the eyes and the mouth are in each (`mark`), and costs nothing more to draw.

import { BufferAttribute, Quaternion, Vector2, Vector3, Vector4, type Bone, type BufferGeometry } from 'three';
import { turnWorld } from './limb';
import type { Who } from './person';

export type Mood = 'calm' | 'worried' | 'afraid' | 'pain' | 'angry' | 'out' | 'dead';
/** The lids from open to shut, the brows up or down, their inner ends up or down, and the jaw from shut to open. */
export interface Looks { lid: number; brow: number; tilt: number; jaw: number }

/** The brows are modelled in a frown, which a calm face smooths out. */
export const LOOKS: Record<Mood, Looks> = {
  calm: { lid: 0.08, brow: 0.1, tilt: 0.35, jaw: 0 },
  worried: { lid: 0, brow: 0.6, tilt: 0.9, jaw: 0.12 },
  afraid: { lid: 0, brow: 1, tilt: 1.1, jaw: 0.5 },
  pain: { lid: 0.72, brow: -0.35, tilt: 0.8, jaw: 0.6 },
  angry: { lid: 0.2, brow: -0.6, tilt: -0.7, jaw: 0.1 },
  out: { lid: 0.94, brow: 0.1, tilt: 0.4, jaw: 0.3 },
  dead: { lid: 0.3, brow: -0.2, tilt: -0.2, jaw: 0.45 },
};

const SHUT = 0.07, KEPT = 0.04, OPENS = 0.15;
/** How shut the lids are, `t` seconds into a blink. Pure. */
export function blinkAt(t: number): number {
  if (t < 0 || t > SHUT + KEPT + OPENS) return 0;
  if (t < SHUT) return t / SHUT;
  return t < SHUT + KEPT ? 1 : 1 - (t - SHUT - KEPT) / OPENS;
}

/** How far a head turns after something, in radians, and how far the eyes go beyond that. */
export const TURN = { yaw: 1.05, pitch: 0.45 }, EYES = { yaw: 0.42, pitch: 0.26 };
const within = (v: number, most: number) => Math.max(-most, Math.min(most, v));

/** Where the head goes to see something at `yaw` and `pitch` from straight ahead; what is behind it is left alone. Pure. */
export function headFor(yaw: number, pitch: number): { yaw: number; pitch: number } {
  if (Math.abs(yaw) > 1.9) return { yaw: 0, pitch: 0 };
  // The eyes do the first of it by themselves.
  const past = (v: number, own: number) => Math.sign(v) * Math.max(0, Math.abs(v) - own);
  return { yaw: within(past(yaw, 0.12), TURN.yaw), pitch: within(past(pitch, 0.08), TURN.pitch) };
}

/** From the middle of the eyes down to where the lips meet, in each figure (m). */
const LIPS: Record<Who, number> = { du: 0.0746, man1: 0.0734, man2: 0.0722, polis: 0.0767, kvinna1: 0.0612, kvinna2: 0.0608, mira: 0.061 };

/** What `mark` found: where the eyes and the mouth are, and where in the picture the lids' own skin is. */
export interface Features { eyes: Vector4; jaw: Vector2; lid: Vector2; lips: number }

/**
 * Reads a figure's face: which corners are eyes and brows (each has its own place in the picture, `finish.py`), and how
 * much each of the others goes along with the jaw. Written to the attribute `aFace`: the part (1 and 2 the eyes, 3 a
 * brow; `held.ts` has more), the jaw's share, and whether it is inside the mouth.
 */
export function mark(shape: BufferGeometry, who: Who): Features {
  const p = shape.getAttribute('position'), n = shape.getAttribute('normal'), uv = shape.getAttribute('uv'), out = new Float32Array(p.count * 3);
  const low = new Vector3(9, 9, 9), high = new Vector3(-9, -9, -9), at = new Vector3();
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    if (u < 0.745 || v < 0.25 || v > 0.5) continue;
    if (v > 0.375) { out[i * 3] = 3; continue; }
    if (u > 0.88) continue;
    out[i * 3] = p.getX(i) > 0 ? 1 : 2;
    at.set(Math.abs(p.getX(i)), p.getY(i), p.getZ(i));
    low.min(at);
    high.max(at);
  }
  const eyes = new Vector4((low.x + high.x) / 2, (low.y + high.y) / 2, high.z - (high.y - low.y) / 2, (high.y - low.y) / 2), size = eyes.x / 0.03;
  const lips = eyes.y - LIPS[who], skin = (i: number) => uv.getX(i) > 0.5 && uv.getY(i) > 0.5;
  let front = 0;
  for (let i = 0; i < p.count; i++) if (skin(i) && Math.abs(p.getX(i)) < 0.006 && Math.abs(p.getY(i) - lips) < 0.012) front = Math.max(front, p.getZ(i));
  // Round the mouth: what is behind something else is inside it, and an edge of the lips belongs to the lip it hangs from.
  const round: number[] = [], hangs = new Map<string, { y: number; n: number }>(), key = (i: number) => `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`;
  for (let i = 0; i < p.count; i++) if (skin(i) && Math.abs(p.getX(i)) < 0.045 * size && Math.abs(p.getY(i) - lips) < 0.03 * size && p.getZ(i) > front - 0.1 * size) round.push(i);
  const index = shape.getIndex()!, near = new Set(round);
  for (let t = 0; t < index.count; t += 3) for (let k = 0; k < 3; k++) {
    const i = index.getX(t + k);
    if (!near.has(i)) continue;
    const h = hangs.get(key(i)) ?? { y: 0, n: 0 };
    for (const o of [1, 2]) { h.y += p.getY(index.getX(t + ((k + o) % 3))) - p.getY(i); h.n++; }
    hangs.set(key(i), h);
  }
  const inside = new Set(round.filter((i) => round.some((o) => p.getZ(o) > p.getZ(i) + 0.0045 * size && Math.hypot(p.getX(o) - p.getX(i), p.getY(o) - p.getY(i)) < 0.0055 * size)));
  let nearest = 9;
  const lid = new Vector2();
  for (let i = 0; i < p.count; i++) {
    if (!skin(i)) continue;
    const x = Math.abs(p.getX(i)) / size, y = (p.getY(i) - lips) / size, z = (p.getZ(i) - front) / size;
    // The skin between the eye and the cheekbone: clear of the red rims and of the brow.
    const off = Math.hypot(p.getX(i) - eyes.x, p.getY(i) - eyes.y + 0.03 * size, p.getZ(i) - eyes.z - eyes.w * 0.6);
    if (off < nearest) { nearest = off; lid.set(uv.getX(i), uv.getY(i)); }
    // The rims of the lids are red, and show when they are shut.
    if (Math.hypot(Math.abs(p.getX(i)) - eyes.x, p.getY(i) - eyes.y, p.getZ(i) - eyes.z) < eyes.w * 1.13) out[i * 3 + 2] = -1;
    // Between the lips it is what each hangs from, and the way it faces, that tells the lower from the upper.
    const h = hangs.get(key(i)), lean = h ? h.y / h.n / size : 0;
    const under = Math.abs(y) < 0.008 && x < 0.034 ? n.getY(i) * 0.002 - lean - y * 0.35 > 0 : y < 0;
    if (under && z > -0.115 && y > -0.075) {
      const wide = 0.027 + Math.max(0, -y) * 1.15, side = 1 - Math.min(1, Math.max(0, (x / wide - 0.55) / 0.75)), down = Math.min(1, (y + 0.075) / 0.028);
      out[i * 3 + 1] = side * side * (3 - 2 * side) * down;
    }
    if (inside.has(i) && x < 0.032 && Math.abs(y) < 0.024) out[i * 3 + 2] = 1;
    // So is the top of the lower lip, or it would look like a tongue.
    else if (under && n.getY(i) > 0.45 && x < 0.03 && Math.abs(y) < 0.007) out[i * 3 + 2] = 0.8;
  }
  shape.setAttribute('aFace', new BufferAttribute(out, 3));
  return { eyes, jaw: new Vector2(eyes.y - 0.03 * size, 0.02), lid, lips };
}

export const FACE_VERTEX = {
  head: /* glsl */ `
attribute vec3 aFace;
uniform vec4 uFace, uEyes;
uniform vec2 uJaw, uLook;
varying vec3 vPart, vBall;`,
  body: /* glsl */ `
vPart = aFace;
vBall = vec3(0.0);
if (aFace.x > 0.5 && aFace.x < 2.5) {
  vec3 middle = vec3(aFace.x < 1.5 ? uEyes.x : -uEyes.x, uEyes.yz), d = transformed - middle;
  float c = cos(uLook.y), s = sin(uLook.y);
  d.yz = vec2(d.y * c + d.z * s, d.z * c - d.y * s);
  c = cos(uLook.x); s = sin(uLook.x);
  d.xz = vec2(d.x * c + d.z * s, d.z * c - d.x * s);
  transformed = middle + d;
  vBall = d / uEyes.w;
} else if (aFace.x > 2.5 && aFace.x < 3.5) {
  float inner = 1.0 - smoothstep(0.25, 1.9, abs(transformed.x) / uEyes.x);
  float up = uFace.y * 0.17 + uFace.z * (inner - 0.42) * 0.26;
  // The forehead slopes, and it goes along over it.
  transformed.yz += uEyes.x * vec2(up, 0.05 + 0.12 * abs(up));
}
if (aFace.y > 0.0) {
  float a = uFace.w * 0.26 * aFace.y, c = cos(a), s = sin(a);
  vec2 d = transformed.yz - uJaw;
  transformed.yz = uJaw + vec2(d.x * c - d.y * s, d.y * c + d.x * s);
}`,
};

export const FACE_FRAGMENT = {
  head: /* glsl */ `
uniform vec4 uFace, uEyes, uHurt;
uniform vec2 uLid;
uniform float uLips;
varying vec3 vPart, vBall;
float faceShut = 1.0;`,
  // Lids are drawn on the eyes themselves, which lie just behind the real ones.
  map: /* glsl */ `
if (vPart.x > 0.5 && vPart.x < 2.5) {
  // An eye that has been struck swells shut.
  float shut = max(uFace.x, 0.72 * smoothstep(0.35, 1.0, vPart.x < 1.5 ? uHurt.x : uHurt.y));
  float over = mix(0.62, -0.42, shut), under = mix(-0.75, -0.44, shut);
  faceShut = max(smoothstep(over - 0.05, over + 0.05, vBall.y), smoothstep(under + 0.05, under - 0.05, vBall.y));
  float lash = (1.0 - smoothstep(0.0, 0.12, abs(vBall.y - over))) * smoothstep(0.12, 0.4, shut);
  // The upper lid shades the eye.
  diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(over - 0.55, over, vBall.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, uLid).rgb * 0.82, faceShut) * (1.0 - 0.8 * lash);
}
diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, uLid).rgb * 0.62, clamp(-vPart.z, 0.0, 1.0) * smoothstep(0.2, 0.7, uFace.x));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.008, 0.008), clamp(vPart.z, 0.0, 1.0) * smoothstep(0.03, 0.16, uFace.w));
float hurtSide = vRest.x > 0.0 ? uHurt.x : uHurt.y;
if (hurtSide + uHurt.z + uHurt.w > 0.01 && vMapUv.x > 0.5 && vMapUv.y > 0.5 && vRest.z > uEyes.z - uEyes.x * 1.4) {
  float unit = uEyes.x, cloud = eveNoise(vRest.xy / unit * 4.0 + 3.0);
  vec2 off = vec2(abs(vRest.x) - unit * 1.12, vRest.y - uEyes.y + unit * 0.42) / unit;
  // Round the eye and down over the cheekbone: red first, then blue and brown.
  float bruise = hurtSide * smoothstep(1.45, 0.35, length(off * vec2(1.0, 0.95)) + (cloud - 0.5) * 0.5);
  eveTint = mix(vec3(1.0), mix(vec3(0.62, 0.24, 0.26), vec3(0.30, 0.17, 0.30), smoothstep(0.3, 0.95, hurtSide)), bruise * 0.92);
  // From one nostril most, over the lips and down the chin.
  float down = (uLips + unit * 0.62 - vRest.y) / unit, wander = (eveNoise(vec2(vRest.y / unit * 3.0, 7.0)) - 0.5) * 0.3, thin = 0.055 + 0.10 * eveNoise(vec2(vRest.y / unit * 5.0, 2.0));
  float run = smoothstep(thin + 0.06, thin - 0.03, abs(vRest.x / unit - 0.17 - wander)) + 0.7 * smoothstep(0.10, 0.03, abs(vRest.x / unit + 0.17)) * smoothstep(0.55, 0.3, down);
  float nose = clamp(run, 0.0, 1.0) * smoothstep(0.0, 0.1, down) * smoothstep(uHurt.z * 2.1, uHurt.z * 2.1 - 0.25, down) * step(0.05, uHurt.z);
  float lip = uHurt.w * smoothstep(0.34, 0.1, length(vec2((vRest.x - sign(uHurt.x - uHurt.y + 0.001) * unit * 0.45) / unit * 0.8, (vRest.y - uLips + unit * 0.06) / unit * (vRest.y > uLips ? 1.7 : 0.75))) + (cloud - 0.5) * 0.2);
  evePaint = vec4(0.16, 0.006, 0.006, clamp(max(nose, lip), 0.0, 1.0) * 0.88);
}`,
  // Wet, so the lamps stand in them.
  shine: /* glsl */ `
if (faceShut < 0.99) {
  vec3 fn = normalize(vEveN), fe = normalize(cameraPosition - vEve);
  gl_FragColor.rgb += eveLight() * (1.0 - faceShut) * uEvening * (0.10 * pow(max(0.0, dot(fn, normalize(fe + vec3(0.0, 0.7, 0.0)))), 90.0));
}`,
};

const Q = new Quaternion(), R = new Quaternion(), T = new Quaternion(), D = new Vector3(), AX = new Vector3();

export class Face {
  /** As it is drawn: `Looks`, and which way the eyes point. */
  readonly now = { value: new Vector4() };
  readonly look = { value: new Vector2() };
  mood: Mood = 'calm';
  /** What they look at, in the world; null for nothing in particular. */
  at: Vector3 | null = null;
  /** The head stays as the clips have it. */
  stiff = false;
  private felt: { mood: Mood; left: number } | null = null;
  private next = Math.random() * 4;
  private blink = 9;
  private speech = 0;
  private time = Math.random() * 60;
  private readonly head = { yaw: 0, pitch: 0 };
  private readonly dart = { x: 0, y: 0, left: 0 };

  /** @param bind the head's own turn in the figure as it was modelled, taken off to know which way the face is. */
  constructor(private readonly neck: Bone, private readonly skull: Bone, private readonly bind: Quaternion, private readonly random: () => number = Math.random) {}

  /** A feeling that passes. */
  feel(mood: Mood, seconds: number): void { this.felt = { mood, left: seconds }; }

  /** The mouth moves as if they spoke. */
  say(seconds: number): void { this.speech = Math.max(this.speech, seconds); }
  get speaking(): boolean { return this.speech > 0; }

  /** The face itself, however they lie or stand. */
  update(dt: number): void {
    this.time += dt;
    if (this.felt && (this.felt.left -= dt) <= 0) this.felt = null;
    this.speech = Math.max(0, this.speech - dt);
    const mood = this.felt?.mood ?? this.mood, to = LOOKS[mood], n = this.now.value, k = 1 - Math.exp(-dt * (this.felt ? 16 : 7));
    if ((this.next -= dt) <= 0) { this.blink = 0; this.next = mood === 'afraid' ? 1 + this.random() * 2 : 2 + this.random() * 4; }
    this.blink += dt;
    const { time: t } = this;
    // Syllables, and now and then a breath between them.
    const talk = this.speech > 0 ? Math.abs(Math.sin(t * 11.3) * 0.6 + Math.sin(t * 17.9 + 1) * 0.4) * (Math.sin(t * 2.3) > -0.75 ? 0.55 : 0.05) : 0;
    const gnash = mood === 'dead' ? 0.25 * Math.sin(t * 2.1) * Math.sin(t * 0.7) : 0;
    this.lids += (to.lid - this.lids) * k;
    n.x = mood === 'dead' || mood === 'out' ? this.lids : Math.max(this.lids, blinkAt(this.blink));
    n.y += (to.brow - n.y) * k;
    n.z += (to.tilt - n.z) * k;
    n.w += (Math.max(to.jaw + gnash, talk) - n.w) * (1 - Math.exp(-dt * 26));
  }
  private lids = 0;

  /** After the pose: the head turned toward what they look at, and the eyes the rest of the way. */
  turn(dt: number): void {
    const { dart, head } = this;
    let yaw = 0, pitch = 0, seen = false;
    if (this.at) {
      this.skull.getWorldQuaternion(R).multiply(this.bind);
      this.skull.getWorldPosition(D).negate().add(this.at);
      D.y -= 0.06;
      D.applyQuaternion(T.copy(R).invert()).normalize();
      yaw = Math.atan2(D.x, D.z);
      pitch = Math.asin(within(D.y, 1));
      seen = Math.abs(yaw) < 1.9;
    }
    if ((dart.left -= dt) <= 0) {
      const wide = seen ? 0.035 : 0.24;
      dart.left = 0.35 + this.random() * (seen ? 1.2 : 2.2);
      dart.x = (this.random() - 0.5) * 2 * wide;
      dart.y = (this.random() - 0.6) * wide;
    }
    const to = seen && !this.stiff ? headFor(yaw, pitch) : { yaw: 0, pitch: 0 }, k = 1 - Math.exp(-dt * 6);
    head.yaw += (to.yaw - head.yaw) * k;
    head.pitch += (to.pitch - head.pitch) * k;
    if (Math.abs(head.yaw) + Math.abs(head.pitch) > 0.004) {
      if (!this.at) this.skull.getWorldQuaternion(R).multiply(this.bind);
      for (const [joint, share] of [[this.neck, 0.35], [this.skull, 0.65]] as const) {
        turnWorld(joint, Q.setFromAxisAngle(AX.set(1, 0, 0).applyQuaternion(R), -head.pitch * share));
        turnWorld(joint, Q.setFromAxisAngle(AX.set(0, 1, 0).applyQuaternion(R), head.yaw * share));
      }
    }
    // The eyes are there before the head is.
    const l = this.look.value, e = 1 - Math.exp(-dt * 38);
    l.x += (within((seen ? yaw - head.yaw : 0) + dart.x, EYES.yaw) - l.x) * e;
    l.y += (within((seen ? pitch - head.pitch : 0) + dart.y, EYES.pitch) - l.y) * e;
  }
}
