// A limb put where it should be: the two joints above a hand or a foot turned so that it reaches a point, bent the way
// it bends already. For the hands on a scooter's bars and the feet on its deck.

import { Quaternion, Vector3, type Object3D } from 'three';

const a = new Vector3(), b = new Vector3(), c = new Vector3(), ab = new Vector3(), ac = new Vector3(), axis = new Vector3();
const turn = new Quaternion(), above = new Quaternion();

/** Turns a joint by `q`, given in the world's frame. */
export function turnWorld(joint: Object3D, q: Quaternion): void {
  joint.parent!.getWorldQuaternion(above);
  joint.quaternion.premultiply(above).premultiply(q).premultiply(above.invert());
  joint.updateWorldMatrix(false, true);
}

const angle = (cos: number) => Math.acos(Math.max(-1, Math.min(1, cos)));

export function reach(upper: Object3D, lower: Object3D, end: Object3D, to: Vector3): void {
  upper.updateWorldMatrix(true, true);
  upper.getWorldPosition(a);
  lower.getWorldPosition(b);
  end.getWorldPosition(c);
  const long = a.distanceTo(b), short = b.distanceTo(c);
  const far = Math.max(Math.abs(long - short) + 0.01, Math.min(long + short - 0.005, a.distanceTo(to)));
  ab.copy(b).sub(a).normalize();
  ac.copy(c).sub(a).normalize();
  axis.crossVectors(ac, ab);
  if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
  axis.normalize();
  // First the bend, so that the end is as far off as the point is; then the whole limb round to it.
  const was = angle(ac.dot(ab)), now = angle((long * long + far * far - short * short) / (2 * long * far));
  turnWorld(upper, turn.setFromAxisAngle(axis, now - was));
  lower.getWorldPosition(b);
  ab.copy(a).sub(b).normalize();
  ac.copy(end.getWorldPosition(c)).sub(b).normalize();
  const open = angle(ab.dot(ac)), want = angle((long * long + short * short - far * far) / (2 * long * short));
  turnWorld(lower, turn.setFromAxisAngle(axis, want - open));
  end.getWorldPosition(c);
  turnWorld(upper, turn.setFromUnitVectors(c.sub(a).normalize(), ab.copy(to).sub(a).normalize()));
}
