// Domkyrkan as the hunt finds it: the great door of oak with one leaf ajar and the light of the nave behind it, iron
// lanterns on the columns, a floor of stone before the porch, and fire bowls on both sides of the way up to it, as
// people put out in December. The walls are lit from below and the windows are dark (`uFlood` in `evening/light.ts`).
// Three draw calls, and none when it is far off.

import { CustomBlending, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, OneFactor, PlaneGeometry, ShaderMaterial, ZeroFactor, AddEquation, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lit, uniforms, type CityLight, type LightMap } from '../evening/light';
import { STREET_Y } from '../geo';
import { dressed } from './person';
import { boxes, type Box } from './things';

/** The middle of the porch's wall at the street (part 232120028 on the map), and the way it faces. */
const WALL = { x: 686.95, z: -563.05, nx: 0.981, nz: 0.1945 };
/** The whole church from above: x and z from, x and z to. */
const PLOT = [628, -604, 690.5, -543] as const;
/** The fires along the way: how far out from the wall, and how far to each side. */
const FIRES = [3.4, 6.8, 10.2, 13.6], ASIDE = 2.5;
/** The lanterns, on the inner columns: how high, how far out and aside. */
const LANTERN = { y: 2.75, out: 1.86, aside: 2.42 };
const FAR = 150;

type RGB = Box[6];
const OAK: RGB = [0.115, 0.058, 0.027], DEEP: RGB = [0.055, 0.027, 0.013], IRON: RGB = [0.018, 0.018, 0.02], BRASS: RGB = [0.62, 0.40, 0.13], STONE: RGB = [0.30, 0.29, 0.27];

/** One leaf, hung at x 0 and `w` wide toward `side`: planks, a frame, three sunk panels, bands of iron and a ring. */
function leaf(w: number, h: number, side: 1 | -1): BufferGeometry {
  const at = (x: number) => side * x, list: Box[] = [[w, h, 0.06, at(w / 2), h / 2, 0, DEEP]];
  for (const x of [0.07, w - 0.07]) list.push([0.14, h, 0.11, at(x), h / 2, 0, OAK]);
  for (const y of [0.12, 1.02, 1.98, h - 0.1]) list.push([w, 0.2, 0.105, at(w / 2), y, 0, OAK]);
  for (const [y, tall] of [[0.57, 0.56], [1.5, 0.62], [2.42, 0.5]]) list.push([w - 0.5, tall, 0.09, at(w / 2), y, 0, OAK]);
  for (const y of [0.36, 2.2]) list.push([w * 0.7, 0.055, 0.135, at(w * 0.35), y, 0, IRON]);
  list.push([0.05, 0.3, 0.15, at(w - 0.1), 1.18, 0, IRON], [0.035, 0.16, 0.2, at(w - 0.1), 1.2, 0, BRASS]);
  return boxes(list);
}

const lantern = (x: number, y: number, z: number): Box[] => [
  [0.05, 0.05, 0.34, x, y + 0.36, z - 0.14, IRON], [0.30, 0.04, 0.30, x, y + 0.25, z, IRON], [0.18, 0.07, 0.18, x, y + 0.3, z, IRON], [0.26, 0.04, 0.26, x, y - 0.25, z, IRON],
  ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]): Box => [0.022, 0.48, 0.022, x + a * 0.12, y, z + b * 0.12, IRON]),
];

/** Flames: a card each that turns to the eye, all in one call, laid on without touching how wet the ground is. */
function flames(spots: Array<[x: number, y: number, z: number, size: number]>): InstancedMesh {
  const material = new ShaderMaterial({
    name: 'flames', uniforms: { uTime: uniforms.uTime },
    vertexShader: /* glsl */ `
varying vec2 vAt;
varying float vSeed;
void main() {
  vAt = uv;
  vec4 mid = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float size = length(instanceMatrix[0].xyz);
  vSeed = fract(mid.x * 3.7 + mid.z * 5.3);
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - mid.xyz));
  gl_Position = projectionMatrix * viewMatrix * vec4(mid.xyz + side * position.x * size + vec3(0.0, position.y * size, 0.0), 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform float uTime;
varying vec2 vAt;
varying float vSeed;
void main() {
  float t = uTime * (5.0 + vSeed * 2.0) + vSeed * 40.0, up = vAt.y;
  float sway = (sin(t + up * 5.0) * 0.6 + sin(t * 2.3 + up * 9.0) * 0.4) * 0.10 * up;
  float tall = 0.78 + 0.16 * sin(t * 1.7) * sin(t * 0.61);
  float wide = 0.20 * sqrt(max(0.0, up * 3.0)) * max(0.0, 1.0 - up / tall);
  float x = abs(vAt.x - 0.5 + sway);
  float body = smoothstep(wide, wide * 0.25, x) * step(up, tall);
  float halo = 0.10 * smoothstep(0.5, 0.0, length((vAt - vec2(0.5, 0.36)) * vec2(1.0, 0.9)));
  vec3 colour = mix(vec3(2.6, 0.62, 0.08), vec3(3.0, 1.9, 0.75), smoothstep(wide, 0.0, x) * (1.0 - up));
  gl_FragColor = vec4(colour * body + vec3(1.0, 0.42, 0.10) * halo, 0.0);
}`,
    transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
  });
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1).translate(0, 0.5, 0), material, spots.length), m = new Matrix4();
  spots.forEach(([x, y, z, s], i) => mesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(x, y, z)));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

export class Church {
  readonly group = new Group();
  private readonly paving: MeshBasicMaterial;

  constructor(parent: Group, lights: LightMap) {
    const { group } = this;
    group.name = 'church';
    group.position.set(WALL.x, STREET_Y, WALL.z);
    group.rotation.y = Math.atan2(WALL.nx, WALL.nz);
    // The left leaf is shut, the right one stands ajar.
    const parts = [
      leaf(1.4, 3.0, 1).translate(-1.4, 0.02, 0.24),
      leaf(1.4, 3.0, -1).rotateY(0.62).translate(1.4, 0.02, 0.24),
      boxes([[3.4, 0.05, 0.7, 0, 0.02, 0.4, STONE], ...[-1, 1].flatMap((s) => lantern(s * LANTERN.aside, LANTERN.y, LANTERN.out + 0.2))]),
      boxes(FIRES.flatMap((out) => [-1, 1].flatMap((s): Box[] => [[0.26, 0.13, 0.26, s * ASIDE, 0.065, out, IRON], [0.3, 0.025, 0.3, s * ASIDE, 0.13, out, IRON]]))),
    ];
    const solid = new Mesh(mergeGeometries(parts), dressed(new MeshBasicMaterial({ vertexColors: true })));
    parts.forEach((p) => p.dispose());
    this.paving = lit(new MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 'open');
    const floor = new Mesh(new PlaneGeometry(ASIDE * 2 + 1.2, 15.4).rotateX(-Math.PI / 2).translate(0, 0.012, 7.7), this.paving);
    floor.renderOrder = 0;
    const fires = flames([
      ...FIRES.flatMap((out) => [-1, 1].map((s): [number, number, number, number] => [s * ASIDE, 0.12, out, 0.62])),
      ...[-1, 1].map((s): [number, number, number, number] => [s * LANTERN.aside, LANTERN.y - 0.2, LANTERN.out + 0.2, 0.46]),
    ]);
    group.add(solid, floor, fires);
    parent.add(group);

    const glow = (out: number, aside: number, r: number, colour: number, power: number): CityLight => ({ x: WALL.x + WALL.nx * out + WALL.nz * aside, z: WALL.z + WALL.nz * out - WALL.nx * aside, r, colour, power });
    lights.add([
      glow(1.6, 0.5, 7, 0xffb45e, 0.9),
      ...FIRES.flatMap((out) => [-1, 1].map((s) => glow(out, s * ASIDE, 4.6, 0xff8a3a, 0.55))),
    ]);
    uniforms.uChurch.value.set(...PLOT);
    uniforms.uFlood.value = 1;
  }

  update(x: number, z: number, under: boolean): void {
    this.group.visible = !under && Math.hypot(x - WALL.x, z - WALL.z) < FAR;
    // As bright by day, and as dark at night, as the ground it lies on.
    this.paving.color.setRGB(0.32, 0.30, 0.27).multiplyScalar(1 - 0.925 * uniforms.uEvening.value);
  }
}
