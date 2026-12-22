// The courier's bag and the parcel.

import { BoxGeometry, BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dressed } from './person';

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
export function parcel(): Mesh {
  return thing([[0.42, 0.26, 0.32, 0, 0.13, 0, [0.46, 0.29, 0.15]], [0.07, 0.262, 0.322, 0, 0.13, 0, [0.62, 0.48, 0.28]], [0.13, 0.005, 0.09, 0.12, 0.262, 0.05, [0.85, 0.84, 0.8]]]);
}
