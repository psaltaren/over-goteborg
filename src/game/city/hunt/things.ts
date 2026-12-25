// The courier's bag and the parcel.

import { BoxGeometry, BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dressed, type Person } from './person';

export type Box = [w: number, h: number, d: number, x: number, y: number, z: number, colour: [number, number, number]];

/** Boxes of one colour each, as one piece, with the ways their sides face. */
export function boxes(list: Box[]): BufferGeometry {
  const parts = list.map(([w, h, d, x, y, z, c]) => {
    const g = new BoxGeometry(w, h, d).translate(x, y, z).deleteAttribute('uv');
    const n = g.getAttribute('position').count;
    return g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => c[i % 3]), 3));
  });
  const all = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return all;
}

const thing = (list: Box[]) => new Mesh(boxes(list), dressed(new MeshBasicMaterial({ vertexColors: true })));

/** Worn on the back: a square bag with a pale stripe that takes the light. Hung with its straps' side at z 0. */
export function bag(): Mesh {
  return thing([
    [0.36, 0.42, 0.24, 0, 0, -0.12, [0.030, 0.045, 0.055]], [0.37, 0.05, 0.25, 0, 0.19, -0.12, [0.015, 0.02, 0.025]],
    [0.362, 0.028, 0.242, 0, -0.06, -0.12, [0.75, 0.78, 0.74]], [0.05, 0.4, 0.02, 0.12, 0.02, 0.01, [0.015, 0.02, 0.025]], [0.05, 0.4, 0.02, -0.12, 0.02, 0.01, [0.015, 0.02, 0.025]],
  ]);
}

/** On the ground: brown card, tape, and a label nobody should read. */
/** A telephone, as it is held. */
export const handset = (): Mesh => thing([[0.08, 0.17, 0.014, 0, 0, 0, [0.03, 0.03, 0.035]], [0.07, 0.155, 0.004, 0, 0, 0.009, [0.55, 0.75, 0.95]]]);

export function parcel(): Mesh {
  return thing([[0.42, 0.26, 0.32, 0, 0.13, 0, [0.46, 0.29, 0.15]], [0.07, 0.262, 0.322, 0, 0.13, 0, [0.62, 0.48, 0.28]], [0.13, 0.005, 0.09, 0.12, 0.262, 0.05, [0.85, 0.84, 0.8]]]);
}

/** A dressing: a green box with a white cross on its lid and on its sides. */
export function kit(): BufferGeometry {
  const white: Box[6] = [1.5, 1.6, 1.5], green: Box[6] = [0.02, 0.42, 0.16];
  return boxes([
    [0.4, 0.15, 0.3, 0, 0.075, 0, green], [0.2, 0.008, 0.06, 0, 0.152, 0, white], [0.06, 0.008, 0.2, 0, 0.153, 0, white],
    [0.11, 0.035, 0.306, 0, 0.075, 0, white], [0.035, 0.11, 0.308, 0, 0.075, 0, white], [0.12, 0.03, 0.04, 0, 0.165, 0, [0.05, 0.06, 0.06]],
  ]);
}

/** A police officer's yellow vest with its two pale bands, and a dark cap, hung on a figure's own joints. */
export function uniform(person: Person): Person {
  const { root, bones } = person, chest = bones.get('spine_02'), head = bones.get('head') ?? bones.get('Head');
  if (!chest || !head) return person;
  root.updateWorldMatrix(true, true);
  const paint = (g: BufferGeometry, colour: (y: number) => [number, number, number]) => {
    const flat = g.toNonIndexed().deleteAttribute('uv'), p = flat.getAttribute('position'), c: number[] = [];
    g.dispose();
    for (let i = 0; i < p.count; i += 3) { const mid = colour((p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3); c.push(...mid, ...mid, ...mid); }
    return new Mesh(flat.setAttribute('color', new Float32BufferAttribute(c, 3)), dressed(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })));
  };
  const at = (bone: typeof chest) => root.worldToLocal(bone.getWorldPosition(new Vector3()));
  const vest = paint(new CylinderGeometry(0.2, 0.205, 0.46, 18, 12, true).scale(1, 1, 0.86), (y) => ([2, 3, 6, 7].includes(Math.floor((y + 0.23) / (0.46 / 12))) ? [0.8, 0.82, 0.8] : [0.62, 0.78, 0.05]));
  root.add(vest);
  vest.position.copy(at(chest)).add(new Vector3(0, 0.07, 0.045));
  chest.attach(vest);
  const cap = paint(new CylinderGeometry(0.125, 0.098, 0.075, 16, 1).scale(1, 1, 1.12), () => [0.012, 0.016, 0.035]);
  root.add(cap);
  cap.position.copy(at(head)).add(new Vector3(0, 0.145, 0.03));
  head.attach(cap);
  // The baton, out from the fist as a hanging arm holds it: forwards and a little down.
  const hand = bones.get('hand_r'), fingers = bones.get('middle_01_r');
  if (hand) {
    const baton = paint(new CylinderGeometry(0.014, 0.017, 0.5, 8, 1).rotateX(Math.PI / 2 + 0.35).translate(0, -0.05, 0.17), () => [0.01, 0.01, 0.013]);
    baton.name = 'baton';
    root.add(baton);
    baton.position.copy(at(hand)).lerp(at(fingers ?? hand), 0.8);
    hand.attach(baton);
  }
  return person;
}
