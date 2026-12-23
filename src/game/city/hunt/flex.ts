// The body gives where it is struck: joints near the blow are knocked out of the pose the clips give them and pulled
// back by their muscles (`Joint` in `impact.ts`), so that no two blows look alike.

import { Quaternion, Vector3, type Object3D } from 'three';
import { Joint, type Part } from './impact';
import { turnWorld } from './limb';

/** The joints that give, from the hips out, and how stiff each is. */
const ORDER: Array<[string, number, number]> = [
  ['spine_01', 130, 0.5], ['spine_02', 120, 0.5], ['spine_03', 110, 0.5], ['neck_01', 85, 0.7], ['head', 70, 0.8],
  ...(['l', 'r'] as const).flatMap((s): Array<[string, number, number]> => [[`upperarm_${s}`, 55, 1.3], [`lowerarm_${s}`, 60, 1.2], [`thigh_${s}`, 120, 0.6], [`calf_${s}`, 90, 0.9]]),
];

/** Who feels a blow at each part, and how much of it. */
const FEELS = (part: Part): Array<[string, number]> => {
  const s = part.slice(-2);
  if (part === 'head') return [['head', 0.75], ['neck_01', 0.55], ['spine_03', 0.3], ['spine_02', 0.22], ['spine_01', 0.15]];
  if (part === 'chest') return [['spine_03', 0.4], ['spine_02', 0.4], ['spine_01', 0.3], ['neck_01', -0.35], ['head', -0.3], ['upperarm_l', -0.4], ['upperarm_r', -0.4]];
  if (part === 'belly') return [['spine_01', -0.4], ['spine_02', -0.35], ['spine_03', -0.25], ['neck_01', -0.3], ['upperarm_l', -0.3], ['upperarm_r', -0.3]];
  if (part.startsWith('upperarm')) return [[part, 0.9], ['spine_03', 0.32], ['spine_02', 0.22], ['head', -0.2]];
  if (part.startsWith('lowerarm')) return [[part, 1], [`upperarm${s}`, 0.7], ['spine_03', 0.16]];
  if (part.startsWith('thigh')) return [[part, 0.6], ['spine_01', -0.3], ['spine_02', -0.2]];
  return [[part, 0.9], [`thigh${s}`, 0.35], ['spine_01', -0.2]];
};

const Q = new Quaternion(), A = new Vector3(), P = new Vector3();

export class Flex {
  private readonly joints: Array<{ bone: Object3D; joint: Joint; on: boolean }> = [];
  private readonly by = new Map<string, { bone: Object3D; joint: Joint; on: boolean }>();

  constructor(bones: Map<string, Object3D>) {
    for (const [name, stiff, most] of ORDER) {
      const bone = bones.get(name);
      if (!bone) continue;
      const j = { bone, joint: new Joint(stiff, Math.sqrt(stiff) * 0.95, most), on: false };
      this.joints.push(j);
      this.by.set(name, j);
    }
  }

  /** Struck at `at` along `way` (a unit vector) with so many newton seconds. */
  knock(part: Part, at: { x: number; y: number; z: number }, way: { x: number; y: number; z: number }, push: number): void {
    for (const [name, k] of FEELS(part)) {
      const j = this.by.get(name);
      if (!j) continue;
      // The arm of the push: from the joint to where it took, and always a little upward along the trunk.
      j.bone.getWorldPosition(P);
      A.set(at.x - P.x, at.y - P.y, at.z - P.z);
      if (/spine|neck|head/.test(name)) A.set(A.x * 0.4, Math.abs(A.y) + 0.35, A.z * 0.4);
      A.normalize().cross(P.set(way.x, way.y, way.z)).multiplyScalar(push * k * 0.42);
      j.joint.knock(A.x, A.y, A.z);
      j.on = true;
    }
  }

  /** After the clips and the pose, every frame. */
  apply(dt: number): void {
    for (const j of this.joints) {
      if (!j.on) continue;
      j.on = j.joint.update(dt);
      const [x, y, z] = j.joint.at, angle = Math.hypot(x, y, z);
      if (angle > 1e-4) turnWorld(j.bone, Q.setFromAxisAngle(A.set(x / angle, y / angle, z / angle), angle));
    }
  }
}
