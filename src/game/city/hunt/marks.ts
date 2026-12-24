// What lies on the ground in the hunt, all of it one draw call: blood (splashes, drops, pools), the soft shade under
// whoever stands there, and the headlights' pools before the cars. Laid over the street without touching how wet it is
// (the picture's alpha, `evening/post.ts`), so blood lies in the puddle and mirrors with it. And the drops in the air.

import { AddEquation, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, OctahedronGeometry, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, ZeroFactor, type Group } from 'three';
import { LIGHT_GLSL, lit, uniforms } from '../evening/light';
import type { Lamp } from './cast';

/** What a mark is: a splash, a pool that spreads, a smear (a track of blood dragged), a shade, a headlight. */
export type Mark = 'splash' | 'pool' | 'smear' | 'shade' | 'beam';
const KIND: Record<Mark, number> = { splash: 0, pool: 1, smear: 2, shade: 3, beam: 4 };

const VERTEX = /* glsl */ `
attribute vec4 aMark;
varying vec2 vAt;
varying vec4 vMark;
varying vec3 vEve;
void main() {
  vAt = uv * 2.0 - 1.0;
  vMark = aMark;
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vEve = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying vec4 vMark;
${LIGHT_GLSL}
void main() {
  float kind = vMark.x, seed = vMark.y, much = vMark.z;
  float r = length(vAt);
  if (kind > 3.5) {
    // A headlight's pool: from the car's nose (y -1) outward, brightest near.
    float along = vAt.y * 0.5 + 0.5;
    float wide = 0.22 + along * 0.72;
    float k = smoothstep(1.0, 0.0, abs(vAt.x) / wide) * smoothstep(0.0, 0.10, along) * pow(max(0.0, 1.0 - along), 1.4);
    gl_FragColor = vec4(vec3(1.0, 0.86, 0.64) * k * much * 0.42, 0.0);
    return;
  }
  if (kind > 2.5) {
    float k = smoothstep(1.0, 0.15, r);
    gl_FragColor = vec4(0.0, 0.0, 0.0, k * k * much);
    return;
  }
  vec2 q = vAt + seed * 17.0;
  float a = atan(vAt.y, vAt.x);
  float rough = eveNoise(q * 3.1) * 0.55 + eveNoise(q * 8.3) * 0.3;
  float body;
  if (kind > 1.5) {
    // Dragged: broad and torn, streaked the way it went, open where the cloth lifted.
    float streaks = eveNoise(vec2(vAt.x * 7.0 + seed * 31.0, vAt.y * 0.9 + seed * 5.0)) * 0.6 + eveNoise(vec2(vAt.x * 19.0 + seed * 7.0, vAt.y * 1.7)) * 0.4;
    body = streaks * 0.95 - 0.36 - abs(vAt.x) * 0.36 - smoothstep(0.55, 1.0, abs(vAt.y)) * 0.4 + rough * 0.12;
  }
  else if (kind > 0.5) body = 0.86 - r - rough * 0.35;
  else {
    // A splash: an uneven middle, a few thin runs thrown out from it that end in a drop, and small drops round about.
    body = 0.40 - r - rough * 0.34;
    float turn = (a / 6.28318 + 0.5) * 13.0, arm = floor(turn);
    float reach = 0.32 + 0.6 * eveHash(vec2(arm, seed * 91.0)) * eveHash(vec2(arm + 5.0, seed * 57.0));
    float bend = (fract(turn) - 0.5 + (eveHash(vec2(arm, seed * 13.0)) - 0.5) * 0.5) / 13.0 * 6.28318;
    float side = abs(sin(bend)) * r;
    body = max(body, (0.030 * (1.0 - r / reach) + 0.004 - side) * step(r, reach) * 3.0);
    body = max(body, (0.022 + 0.03 * eveHash(vec2(arm, seed * 3.0)) - length(vec2(side, (r - reach) * 0.55))) * 3.0);
    vec2 cell = floor(q * 7.0), in_ = fract(q * 7.0) - 0.5;
    float drop = eveHash(cell);
    float near = 0.26 * drop * drop * (1.05 - r) - length(in_ - (vec2(eveHash(cell + 2.0), eveHash(cell + 5.0)) - 0.5) * 0.6);
    body = max(body, step(0.5, drop) * near * 0.7);
  }
  float cover = smoothstep(0.0, 0.05, body);
  if (cover * much < 0.01) discard;
  float thick = smoothstep(0.0, 0.32, body);
  // Rain thins it from the edges in, and carries the colour out into the water.
  float left = clamp(much * 1.6 - (1.0 - thick) * (1.0 - much) * 1.3, 0.0, 1.0);
  vec3 blood = mix(vec3(0.17, 0.007, 0.006), vec3(0.055, 0.002, 0.002), thick);
  vec3 here = eveLight();
  vec3 shown = mix(blood * 0.95, blood * 0.16 * (uShade + here), uEvening);
  // A wet edge that takes the lamps' light.
  shown += here * 0.004 * smoothstep(0.16, 0.0, abs(body - 0.07)) * uEvening;
  float alpha = cover * left * mix(0.72, 0.95, thick);
  gl_FragColor = vec4(shown * alpha, alpha);
}`;

/** Marks lie on the ground this far over it. */
const LIFT = 0.012;

interface Placed { x: number; y: number; z: number; w: number; h: number; yaw: number; kind: Mark; seed: number; much: number; to: number; age: number }

/** What moves every frame gets a place of its own: a shade under each person, a beam before each car. */
export interface Follower { set(x: number, y: number, z: number, w: number, h: number, yaw: number, much: number): void; remove(): void }

export class Marks {
  readonly mesh: InstancedMesh;
  readonly drops: InstancedMesh;
  /** The blood that lies there, oldest first, for whoever follows the trail. */
  readonly blood: Placed[] = [];
  /** Blood may be turned off: then none is spilled or laid. */
  bloody = true;
  /** The lamp whose light throws a shadow from a place, if any near enough to be seen (`cast.ts`). */
  lamp: (x: number, z: number) => Lamp | null = () => null;
  private readonly followers = new Set<Placed>();
  private readonly data: InstancedBufferAttribute;
  private readonly flying: Array<{ p: Vector3; v: Vector3; size: number; ground: number }> = [];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly v = new Vector3();
  private readonly s = new Vector3();
  private readonly up = new Vector3(0, 1, 0);

  constructor(group: Group, private readonly most: number, private readonly mostDrops: number, private readonly groundAt: (x: number, y: number, z: number) => number) {
    const plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.data = new InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    plane.setAttribute('aMark', this.data);
    const material = new ShaderMaterial({
      name: 'marks', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
    });
    this.mesh = new InstancedMesh(plane, material, most);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.count = 0;
    this.drops = new InstancedMesh(new OctahedronGeometry(1, 1), lit(new MeshBasicMaterial({ color: 0x3a0202 }), 'plain'), mostDrops);
    this.drops.instanceMatrix.setUsage(DynamicDrawUsage);
    this.drops.frustumCulled = false;
    this.drops.count = 0;
    group.add(this.mesh, this.drops);
  }

  follow(kind: Mark): Follower {
    const p: Placed = { x: 0, y: -999, z: 0, w: 0, h: 0, yaw: 0, kind, seed: 0, much: 0, to: 0, age: 0 };
    this.followers.add(p);
    return {
      set: (x, y, z, w, h, yaw, much) => { Object.assign(p, { x, y, z, w, h, yaw, much }); },
      remove: () => { this.followers.delete(p); },
    };
  }

  /** Blood on the ground at a place, `size` meters across half of it. */
  lay(kind: 'splash' | 'pool' | 'smear', x: number, y: number, z: number, size: number, yaw = Math.random() * 7, long = size, much = 1): void {
    if (!this.bloody) return;
    this.blood.push({ x, y: this.groundAt(x, y, z), z, w: kind === 'pool' ? size * 0.25 : size, h: kind === 'pool' ? size * 0.25 : long, yaw, kind, seed: Math.random(), much, to: size, age: 0 });
    const room = this.most - this.followers.size - 4;
    if (this.blood.length > room) this.blood.splice(0, this.blood.length - room);
  }

  /** Drops thrown from a wound, `along` the way the blow went. */
  spray(x: number, y: number, z: number, along: { x: number; z: number }, count: number, force: number): void {
    if (!this.bloody) return;
    const ground = this.groundAt(x, y, z);
    for (let i = 0; i < count && this.flying.length < this.mostDrops; i++) {
      const spread = 0.6 + Math.random() * 0.6;
      this.flying.push({
        p: new Vector3(x, y, z).add(this.v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.15)),
        v: new Vector3(along.x * force * Math.random() + (Math.random() - 0.5) * force * spread, Math.random() * force * 0.7 + 0.5, along.z * force * Math.random() + (Math.random() - 0.5) * force * spread),
        size: 0.003 + Math.random() ** 3 * 0.010, ground,
      });
    }
  }

  clear(): void {
    this.blood.length = this.flying.length = 0;
  }

  update(dt: number, wet: number): void {
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const d = this.flying[i];
      d.v.y -= 9.8 * dt;
      d.p.addScaledVector(d.v, dt);
      if (d.p.y > d.ground) continue;
      this.flying.splice(i, 1);
      if (d.size > 0.0055) this.lay('splash', d.p.x, d.ground + 0.4, d.p.z, d.size * (6 + Math.random() * 8));
    }
    this.flying.forEach((d, i) => {
      // Stretched along its flight.
      const fast = d.v.length();
      this.q.setFromUnitVectors(this.up, this.v.copy(d.v).divideScalar(Math.max(0.01, fast)));
      this.m.compose(d.p, this.q, this.s.set(d.size, d.size * (1 + fast * 0.35), d.size));
      this.drops.setMatrixAt(i, this.m);
    });
    this.drops.count = this.flying.length;
    this.drops.visible = this.flying.length > 0;
    this.drops.instanceMatrix.needsUpdate = true;

    let n = 0;
    const put = (p: Placed) => {
      if (n >= this.most || p.much <= 0) return;
      this.m.compose(this.v.set(p.x, p.y + LIFT, p.z), this.q.setFromAxisAngle(this.up, p.yaw), this.s.set(p.w, 1, p.h));
      this.mesh.setMatrixAt(n, this.m);
      this.data.setXYZW(n++, KIND[p.kind], p.seed, p.much, 0);
    };
    for (let i = this.blood.length - 1; i >= 0; i--) {
      const p = this.blood[i];
      p.age += dt;
      if (p.kind === 'pool') p.w = p.h = p.to * (0.25 + 0.75 * (1 - Math.exp(-p.age * 0.5)));
      // Small drops are gone in a minute of rain, a pool stays for several.
      p.much -= (dt * wet) / (p.kind === 'pool' ? 400 : 60 + p.w * 500);
      if (p.much <= 0) this.blood.splice(i, 1);
    }
    for (const p of this.blood) put(p);
    for (const p of this.followers) put(p);
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = this.data.needsUpdate = true;
  }
}
