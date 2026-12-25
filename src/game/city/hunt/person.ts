// A person of flesh and cloth: one of the modelled figures (`people/`, built by `scripts/people`), its skeleton moved by
// recorded motion. The steps follow the ground: each gait's own speed is measured from its feet as the file loads, and
// the clips are then played exactly as fast as the person moves, so no foot slides.

import { AnimationClip, AnimationMixer, Color, Group, LoopOnce, LoopRepeat, Matrix4, MeshBasicMaterial, Quaternion, SkinnedMesh, Vector3, Vector4, type AnimationAction, type Bone, type BufferGeometry, type Mesh, type MeshStandardMaterial, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Face, FACE_FRAGMENT, FACE_VERTEX, mark, type Features } from './face';
import { Fists } from './fists';
import { Flex } from './flex';
import { equip, Held, HELD_FRAGMENT, HELD_VERTEX } from './held';
import { reach, turnWorld } from './limb';
import { Cast, type Lamp } from './cast';
import { limped, Scars } from './scars';
import { lit } from '../evening/light';
import du from './people/du.glb?url';
import kvinna1 from './people/kvinna1.glb?url';
import kvinna2 from './people/kvinna2.glb?url';
import man1 from './people/man1.glb?url';
import man2 from './people/man2.glb?url';
import mira from './people/mira.glb?url';
import polis from './people/polis.glb?url';

const FILES = { du, mira, man1, man2, kvinna1, kvinna2, polis };
export type Who = keyof typeof FILES;

/** The clips that carry a person along, slowest first; the others are played on the spot. */
export const GAITS = ['walk', 'jog', 'sprint'] as const;
type Gait = (typeof GAITS)[number] | 'sneak';

/** A gait as measured: how fast it carries one, and where in it the left foot stands under the body. */
export interface Stride { speed: number; phase: number; length: number }

interface Model { scene: Object3D; clips: Map<string, AnimationClip>; strides: Map<Gait, Stride>; material: MeshBasicMaterial; ease: Ease[]; face: Features }

/** A joint of the legs and how it is turned, in its own frame, to bring the feet in under the body. */
interface Ease { joint: string; turn: Quaternion }

/**
 * The recorded actor waits with the feet wide apart, ready to fight; people in the street stand on theirs. The pose
 * `idle` is read once: each thigh is turned so that the foot comes in under its hip, and the foot turned back level.
 */
function eased(scene: Object3D): Ease[] {
  const at = (name: string) => scene.getObjectByName(name)!.getWorldPosition(new Vector3()), way = (name: string) => scene.getObjectByName(name)!.getWorldQuaternion(new Quaternion());
  scene.updateMatrixWorld(true);
  const feet = { l: at('foot_l'), r: at('foot_r') }, middle = (feet.l.z + feet.r.z) / 2, out: Ease[] = [];
  for (const s of ['l', 'r'] as const) {
    const hip = at(`thigh_${s}`), to = new Vector3(hip.x * 1.12, feet[s].y, middle + (feet[s].z - middle) * 0.4);
    const turn = new Quaternion().setFromUnitVectors(feet[s].clone().sub(hip).normalize(), to.sub(hip).normalize());
    const above = scene.getObjectByName(`thigh_${s}`)!.parent!.getWorldQuaternion(new Quaternion()), calf = way(`calf_${s}`);
    out.push({ joint: `thigh_${s}`, turn: above.clone().invert().multiply(turn).multiply(above) });
    out.push({ joint: `foot_${s}`, turn: calf.clone().invert().multiply(turn.clone().invert()).multiply(calf) });
  }
  return out;
}

/** Which gaits carry a person at `speed`, how much of each, and how much standing still is left. Pure. */
export function blend(speed: number, strides: Array<{ name: string; speed: number }>): Array<{ name: string; weight: number }> {
  if (!strides.length || speed < 0.05) return [];
  if (speed <= strides[0].speed) return [{ name: strides[0].name, weight: Math.min(1, speed / (strides[0].speed * 0.5)) }];
  for (let i = 1; i < strides.length; i++) {
    if (speed > strides[i].speed) continue;
    const k = (speed - strides[i - 1].speed) / (strides[i].speed - strides[i - 1].speed);
    return [{ name: strides[i - 1].name, weight: 1 - k }, { name: strides[i].name, weight: k }];
  }
  return [{ name: strides[strides.length - 1].name, weight: 1 }];
}

/** A gait's own speed and phase, from the feet's path through one turn of it: while a foot is down it goes straight back. */
export function measure(left: Array<{ y: number; z: number }>, right: Array<{ y: number; z: number }>, length: number): Stride {
  const n = left.length, dt = length / n;
  const speeds: number[] = [];
  for (const foot of [left, right]) {
    const low = Math.min(...foot.map((p) => p.y)), high = Math.max(...foot.map((p) => p.y));
    for (let i = 0; i < n; i++) {
      const a = foot[i], b = foot[(i + 1) % n];
      if (Math.max(a.y, b.y) < low + (high - low) * 0.14) speeds.push((a.z - b.z) / dt);
    }
  }
  speeds.sort((a, b) => a - b);
  const speed = speeds.length ? speeds[Math.floor(speeds.length / 2)] : 1;
  // The left foot under the body on its way back.
  let phase = 0, best = Infinity;
  const middle = (Math.min(...left.map((p) => p.z)) + Math.max(...left.map((p) => p.z))) / 2;
  for (let i = 0; i < n; i++) {
    const back = left[i].z - left[(i + 1) % n].z;
    const off = Math.abs(left[i].z - middle) + left[i].y * 2;
    if (back > 0 && off < best) { best = off; phase = i / n; }
  }
  return { speed: Math.max(0.3, speed), phase, length };
}

/** The recorded actor stands hunched, ready for a fight; people in the street hold themselves straighter: how far each joint is leant back, in radians. */
const UPRIGHT: Array<[string, number]> = [['spine_01', -0.05], ['spine_02', -0.09], ['spine_03', -0.09], ['neck_01', 0.02], ['head', 0.13]];

/** Cloth, skin, card or paint, shaded by the evening's lamps, with a bloodiness of its own to share. */
export function dressed(material: MeshBasicMaterial, blood = { value: 0 }, dead = { value: 0 }, coat = 0, cloth = { value: new Vector4(0, 0, 0, 0) }): MeshBasicMaterial {
  material.onBeforeCompile = (shader) => { shader.uniforms.uBlood = blood; shader.uniforms.uDead = dead; shader.uniforms.uCoat = { value: coat }; shader.uniforms.uCloth = cloth; };
  material.customProgramCacheKey = () => 'person';
  return lit(material, 'figure');
}

/** The same, with a face that lives and something in its hands. */
function alive(person: Person, features: Features, material: MeshBasicMaterial, coat: number): MeshBasicMaterial {
  const { face, held } = person, still = { value: 0 }, none = { value: new Matrix4() };
  dressed(material, person.blood, person.dead, coat, person.scars.cloth);
  const before = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    Object.assign(shader.uniforms, { uFace: face.now, uLook: face.look, uHurt: person.scars.face, uLips: { value: features.lips }, uEyes: { value: features.eyes }, uJaw: { value: features.jaw }, uLid: { value: features.lid }, uProp: held?.prop ?? none, uHas: held?.has ?? still, uTint: held?.tint ?? { value: new Color() } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${FACE_VERTEX.head}\n${HELD_VERTEX.head}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${FACE_VERTEX.body}`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>${HELD_VERTEX.body.replace('HELD_NORMAL', 'objectNormal = mat3(uProp) * normal;')}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${FACE_FRAGMENT.head}\n${HELD_FRAGMENT.head}`)
      .replace('#include <map_fragment>', `#include <map_fragment>${FACE_FRAGMENT.map}${HELD_FRAGMENT.map}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>${FACE_FRAGMENT.shine}`);
    before(shader, renderer);
  };
  material.customProgramCacheKey = () => 'person-alive|evening-figure';
  return material;
}

/** The hair under the hood pressed closer to the head, where it came through the cloth; what hangs over the face stays. */
function tuck(shape: BufferGeometry): void {
  const p = shape.getAttribute('position'), uv = shape.getAttribute('uv');
  // Its place in the figure's one picture (`scripts/people/finish.py`).
  const hair = (i: number) => uv.getX(i) > 0.25 && uv.getX(i) < 0.5 && uv.getY(i) > 0.25 && uv.getY(i) < 0.5;
  let top = 0, front = -9, back = 9;
  for (let i = 0; i < p.count; i++) if (hair(i)) { top = Math.max(top, p.getY(i)); front = Math.max(front, p.getZ(i)); back = Math.min(back, p.getZ(i)); }
  const y = top - 0.13, z = (front + back) / 2;
  for (let i = 0; i < p.count; i++) {
    // The scalp goes further in than the hair does, or it would show bare through it.
    if (uv.getX(i) > 0.5 && uv.getY(i) > 0.5 && p.getY(i) > y + 0.012) {
      const k = 1 - 0.24 * Math.min(1, (p.getY(i) - y - 0.012) / 0.03);
      p.setXYZ(i, p.getX(i) * k, y + (p.getY(i) - y) * k, z + (p.getZ(i) - z) * k);
    }
    if (!hair(i)) continue;
    const k = 1 - 0.16 * Math.min(1, Math.max(0, (front - 0.035 - p.getZ(i)) / 0.04));
    p.setXYZ(i, p.getX(i) * k, y + (p.getY(i) - y) * k, z + (p.getZ(i) - z) * k);
  }
  p.needsUpdate = true;
}

/** Who may have an umbrella or a telephone: people in the street. */
const CARRIES = new Set<Who>(['man1', 'man2', 'kvinna1', 'kvinna2']);

const PART = new Quaternion(), TIP = new Quaternion(), AXIS = new Vector3();
const models = new Map<Who, Promise<Model>>();

async function load(who: Who): Promise<Model> {
  const gltf = await new GLTFLoader().loadAsync(FILES[who]);
  const clips = new Map(gltf.animations.map((c) => [c.name.split('_')[0], c]));
  let mesh: SkinnedMesh | null = null;
  gltf.scene.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) mesh = o as SkinnedMesh; });
  if (!mesh) throw new Error(`No figure in ${who}`);
  const shape = (mesh as Mesh).geometry;
  if (who === 'mira') tuck(shape);
  const face = mark(shape, who);
  if (CARRIES.has(who)) equip(shape);
  const map = ((mesh as Mesh).material as MeshStandardMaterial).map;
  if (map) map.anisotropy = 4;
  const material = new MeshBasicMaterial({ map, alphaTest: 0.5, side: 2 });
  const strides = new Map<Gait, Stride>();
  const mixer = new AnimationMixer(gltf.scene);
  const foot = [gltf.scene.getObjectByName('ball_l')!, gltf.scene.getObjectByName('ball_r')!];
  const at = new Vector3();
  for (const name of [...GAITS, 'sneak'] as Gait[]) {
    const clip = clips.get(name);
    if (!clip) continue;
    const action = mixer.clipAction(clip).play();
    const paths: Array<Array<{ y: number; z: number }>> = [[], []];
    const n = 48;
    for (let i = 0; i < n; i++) {
      action.time = (i / n) * clip.duration;
      mixer.update(0);
      gltf.scene.updateMatrixWorld(true);
      foot.forEach((f, k) => { f.getWorldPosition(at); paths[k].push({ y: at.y, z: at.z }); });
    }
    strides.set(name, measure(paths[0], paths[1], clip.duration));
    action.stop();
  }
  const idle = clips.get('idle');
  if (idle) mixer.clipAction(idle).play();
  mixer.update(0);
  const ease = idle ? eased(gltf.scene) : [];
  mixer.stopAllAction();
  mixer.uncacheRoot(gltf.scene);
  return { scene: gltf.scene, clips, strides, material, ease, face };
}

const model = (who: Who) => {
  let m = models.get(who);
  if (!m) models.set(who, (m = load(who)));
  return m;
};

/** Everyone who has been asked for is in memory once this returns. */
export async function people(who: Who[]): Promise<Array<() => Person>> {
  const ready = await Promise.all(who.map(model));
  return ready.map((m, i) => () => new Person(who[i], m));
}

export class Person {
  /** At the feet; faces +z at yaw 0, as every figure in the game does. */
  readonly root = new Group();
  readonly bones = new Map<string, Bone>();
  readonly mesh: SkinnedMesh;
  /** How bloody the clothes are, 0 to 1. */
  readonly blood = { value: 0 };
  /** How long gone they are, 0 to 1: the colour out of the skin, the clothes soiled and torn. */
  readonly dead = { value: 0 };
  /** Joints that are no longer there, and all beyond them. */
  readonly gone = new Set<string>();
  /** What it throws on the ground from the nearest lamp. */
  readonly shadow: Cast;
  /** What gives when struck, over everything else. */
  readonly flex: Flex;
  /** Blows with the hands, and the guard between them. */
  readonly fists: Fists;
  /** How they look, and at what. */
  readonly face: Face;
  /** What is in their hands, for those who carry something. */
  readonly held: Held | null;
  /** What fights and the rain have left on them. */
  readonly scars: Scars;
  /** On the belly, 0 to 1: the whole figure laid down with the head ahead. */
  prone = 0;
  private readonly body: Object3D;
  /** Something shakes or slumps the pose after the clips (a ragdoll, a look over the shoulder). */
  pose: ((dt: number) => void) | null = null;
  /** The joints held straighter, each with the way it leans in its own frame. */
  private readonly upright: Array<{ bone: Bone; turn: Quaternion }> = [];
  /** The legs brought in while standing (`eased`). */
  private readonly legs: Array<{ bone: Bone; turn: Quaternion }> = [];
  /** Every joint as the clips alone have it: the mixer leaves one alone that its clip holds still, so what is added to a pose is taken off before the next. */
  private readonly clean: Array<{ bone: Bone; q: Quaternion; p: Vector3 }> = [];
  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<string, AnimationAction>();
  private readonly weight = new Map<string, number>();
  private once: { name: string; left: number; hold: boolean } | null = null;
  private still = 'idle';
  private cycle = Math.random();
  private speed = 0;
  private melt: { from: Map<Bone, Quaternion>; at: Vector3; age: number; seconds: number } | null = null;
  sneaking = false;

  constructor(readonly who: Who, private readonly model: Model) {
    const body = (this.body = clone(model.scene));
    this.root.add(body);
    let mesh: SkinnedMesh | null = null;
    body.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) mesh = o as SkinnedMesh;
      if ((o as Bone).isBone) this.bones.set(o.name, o as Bone);
    });
    this.mesh = mesh!;
    this.mesh.frustumCulled = false;
    const { skeleton } = this.mesh, skull = this.bones.get('head')!;
    this.face = new Face(this.bones.get('neck_01')!, skull, new Quaternion().setFromRotationMatrix(skeleton.boneInverses[skeleton.bones.indexOf(skull)]));
    const chest = this.bones.get('spine_03')!;
    this.scars = new Scars(chest, new Quaternion().setFromRotationMatrix(skeleton.boneInverses[skeleton.bones.indexOf(chest)]));
    this.held = CARRIES.has(who) ? new Held(this.root, this.bones, this.mesh, model.face.eyes.y + 0.11) : null;
    this.mesh.material = alive(this, model.face, model.material.clone(), who === 'mira' ? 1 : 0);
    this.shadow = new Cast(this.held);
    this.shadow.add(this.mesh);
    body.updateMatrixWorld(true);
    for (const [name, lean] of UPRIGHT) {
      const bone = this.bones.get(name);
      if (!bone?.parent) continue;
      // Leaning is a turn about the way across the shoulders, seen from the joint below.
      const across = new Vector3(1, 0, 0).applyQuaternion(bone.parent.getWorldQuaternion(new Quaternion()).invert());
      this.upright.push({ bone, turn: new Quaternion().setFromAxisAngle(across, lean)});
    }
    for (const { joint, turn } of model.ease) this.legs.push({ bone: this.bones.get(joint)!, turn });
    this.flex = new Flex(this.bones);
    this.fists = new Fists(this.root, this.bones);
    for (const bone of this.bones.values()) this.clean.push({ bone, q: bone.quaternion.clone(), p: bone.position.clone() });
    this.mixer = new AnimationMixer(body);
    for (const [name, clip] of model.clips) {
      const action = this.mixer.clipAction(clip);
      action.setEffectiveWeight(0);
      this.actions.set(name, action);
      this.weight.set(name, 0);
    }
    for (const name of [...GAITS, 'sneak', 'idle', 'hide', 'talk', 'drive']) this.actions.get(name)?.setLoop(LoopRepeat, Infinity).play();
    this.mixer.setTime(Math.random() * 3);
    this.weight.set('idle', 1);
  }

  /** The speed this figure's gait carries it at, for whoever wants it to walk exactly so. */
  gait(name: Gait): number {
    return this.model.strides.get(name)?.speed ?? 0;
  }

  /** What to do while standing: `idle`, `hide`, `talk` or `drive`. */
  stand(as: 'idle' | 'hide' | 'talk' | 'drive'): void {
    this.still = this.actions.has(as) ? as : 'idle';
  }

  /** Hands and feet put on a scooter's bars and deck, in the figure's own frame (+z ahead). */
  private hold(): void {
    const spots: Array<[string, string, string, number, number, number]> = [
      ['upperarm_l', 'lowerarm_l', 'hand_l', 0.22, 1.04, 0.30], ['upperarm_r', 'lowerarm_r', 'hand_r', -0.22, 1.04, 0.30],
      ['thigh_l', 'calf_l', 'foot_l', 0.045, 0.09, 0.12], ['thigh_r', 'calf_r', 'foot_r', -0.045, 0.09, -0.16],
    ];
    this.root.updateWorldMatrix(true, true);
    for (const [upper, lower, end, x, y, z] of spots) reach(this.bones.get(upper)!, this.bones.get(lower)!, this.bones.get(end)!, this.root.localToWorld(new Vector3(x, y, z)));
  }

  private leans = 0;
  /** The bad leg spared: the trunk over it while it bears, and the foot hardly lifted when it does not. */
  private favour(on: number, moving: number): void {
    const { root, bones, scars: { limp } } = this, side = limp.leg === 'l' ? 1 : -1, much = limp.much * moving;
    this.leans += (on * moving - this.leans) * 0.35;
    root.updateWorldMatrix(true, true);
    root.getWorldQuaternion(PART);
    const tip = (name: string, x: number, z: number) => { const a = Math.hypot(x, z); if (a > 1e-3) turnWorld(bones.get(name)!, TIP.setFromAxisAngle(AXIS.set(x / a, 0, z / a).applyQuaternion(PART), a)); };
    // Over to the bad side (about the way ahead, +z), and forward.
    tip('spine_01', 0.05 * much + 0.13 * this.leans, -side * 0.17 * this.leans);
    tip('neck_01', -0.08 * this.leans, side * 0.09 * this.leans);
    const foot = bones.get(`foot_${limp.leg}`)!, end = foot.getWorldPosition(new Vector3()), over = end.y - root.position.y - 0.09;
    if (over > 0) reach(bones.get(`thigh_${limp.leg}`)!, bones.get(`calf_${limp.leg}`)!, foot, end.setY(end.y - over * 0.55 * much));
  }

  /** Standing on a scooter. */
  riding = false;

  /** Plays a clip through once over everything else; `hold` stays in its last pose until `free`. */
  play(name: 'hit' | 'fall' | 'punch' | 'pick', hold = false, rate = 1): number {
    const action = this.actions.get(name);
    if (!action) return 0;
    action.reset().setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.timeScale = rate;
    action.play();
    const length = action.getClip().duration / rate;
    this.once = { name, left: length, hold };
    return length;
  }

  get busy(): boolean { return this.once !== null; }

  free(): void { this.once = null; }

  /** Every frame, `speed` the meters a second it is carried along by whoever moves `root`; below nought it backs. */
  update(dt: number, speed: number): void {
    this.speed += (speed - this.speed) * (1 - Math.exp(-dt * 14));
    const target = new Map<string, number>(), { limp } = this.scars;
    let surge = 0, on = 0;
    const strides = this.model.strides;
    if (this.once) {
      this.once.left -= dt;
      if (this.once.left <= 0.12 && !this.once.hold) this.once = null;
    }
    if (this.once) target.set(this.once.name, 1);
    else {
      const sneak = strides.get('sneak');
      const names = this.sneaking && sneak ? ['sneak'] : GAITS.filter((g) => strides.has(g));
      const mix = blend(Math.abs(this.speed), names.map((n) => ({ name: n, speed: strides.get(n as Gait)!.speed })));
      let moving = 0, length = 0;
      for (const { name, weight } of mix) {
        const s = strides.get(name as Gait)!;
        target.set(name, weight);
        moving += weight;
        length += weight * s.speed * s.length;
      }
      if (moving < 1) target.set(this.sneaking && this.still === 'idle' && this.actions.has('hide') ? 'hide' : this.still, 1 - moving);
      // The whole turn of the legs covers this much ground, whatever is mixed in.
      if (moving > 0) this.cycle = (this.cycle + (this.speed * dt) / (length / moving) + 1) % 1;
      let { cycle } = this;
      if (limp.much > 0.02 && moving > 0 && !this.sneaking) {
        const l = limped(cycle, limp.much, limp.leg), all = length / moving;
        ({ cycle } = l);
        surge = l.ahead * all * Math.min(1, moving);
        on = l.on * Math.min(1, moving);
      }
      for (const [name, s] of strides) this.actions.get(name)!.time = ((cycle + s.phase) % 1) * s.length;
    }
    const k = 1 - Math.exp(-dt * (this.once ? 22 : 11));
    for (const [name, action] of this.actions) {
      const was = this.weight.get(name)!, now = was + ((target.get(name) ?? 0) - was) * k;
      this.weight.set(name, now);
      action.enabled = true;
      action.paused = strides.has(name as Gait);
      action.setEffectiveWeight(now < 0.003 ? 0 : now);
    }
    for (const { bone, q, p } of this.clean) { bone.quaternion.copy(q); bone.position.copy(p); }
    this.mixer.update(dt);
    for (const { bone, q, p } of this.clean) { q.copy(bone.quaternion); p.copy(bone.position); }
    if (!this.sneaking) for (const { bone, turn } of this.upright) bone.quaternion.premultiply(turn);
    // The dead stand as they were recorded: they sway, and what throws them reckons with it.
    const stood = this.dead.value > 0 ? 0 : (this.weight.get('idle') ?? 0) * (1 - this.fists.up);
    if (stood > 0.02 && !this.riding) for (const { bone, turn } of this.legs) bone.quaternion.premultiply(PART.identity().slerp(turn, stood));
    if (this.riding && !this.once) this.hold();
    if (this.prone === 0) this.body.position.z = this.riding ? 0 : surge;
    if (!this.riding && limp.much > 0.02) this.favour(on, Math.min(1, Math.abs(this.speed)));
    if (this.melt) {
      const m = this.melt;
      m.age += dt;
      const k = Math.min(1, m.age / m.seconds), e = k * k * (3 - 2 * k), pelvis = this.bones.get('pelvis')!;
      for (const [b, q] of m.from) b.quaternion.slerpQuaternions(q, b.quaternion.clone(), e);
      pelvis.position.lerpVectors(m.at, pelvis.position.clone(), e);
      if (k >= 1) this.melt = null;
    }
    if (!this.riding) this.fists.pose(dt);
    if (!this.once) this.held?.pose(dt);
    this.pose?.(dt);
    this.flex.apply(dt);
    this.face.update(dt);
    if (this.prone < 0.5) this.face.turn(dt);
    this.lose();
  }

  /** What is gone is drawn into its joint, and the hole there closes. */
  lose(): void { for (const name of this.gone) this.bones.get(name)!.scale.setScalar(0.001); }

  /** Laid on the belly, or stood up: at once, for whoever melts into it (`rise`). */
  lay(prone: number): void {
    this.prone = prone;
    this.body.rotation.x = (prone * Math.PI) / 2;
    this.body.position.set(0, 0.13 * prone, -0.95 * prone);
  }

  /** How it lies or stands now, melted into whatever it does next over some seconds; `move` puts the figure where it goes on from. */
  rise(seconds: number, move: () => void): void {
    this.root.updateWorldMatrix(true, true);
    const pelvis = this.bones.get('pelvis')!;
    const at = pelvis.getWorldPosition(new Vector3()), way = pelvis.getWorldQuaternion(new Quaternion());
    const from = new Map<Bone, Quaternion>();
    for (const b of this.bones.values()) from.set(b, b.quaternion.clone());
    move();
    this.root.updateWorldMatrix(true, true);
    from.set(pelvis, pelvis.parent!.getWorldQuaternion(new Quaternion()).invert().multiply(way));
    this.melt = { from, at: pelvis.parent!.worldToLocal(at), age: 0, seconds };
  }

  /** Every frame it is seen: the lamp that lights it most, and the ground under it. */
  cast(dt: number, lamp: Lamp | null, ground: number): void { this.held?.draw(dt, ground); this.shadow.update(dt, lamp, ground); }

  dispose(): void {
    this.shadow.dispose();
    this.mixer.stopAllAction();
    this.mesh.skeleton.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
    this.root.removeFromParent();
  }
}
