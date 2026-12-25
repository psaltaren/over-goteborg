// The shadow someone throws from the lamp nearest to them: the figure itself drawn once more, flat on the ground, every
// point of it carried straight away from the lamp. Overlapping parts darken the ground once (the picture's stencil), and
// how wet the ground is stays as it was (its alpha).

import { HELD_VERTEX, type Held } from './held';
import { AddEquation, CustomBlending, Mesh, MeshBasicMaterial, NotEqualStencilFunc, OneFactor, OneMinusSrcAlphaFactor, ReplaceStencilOp, SkinnedMesh, Vector3, Vector4, ZeroFactor } from 'three';

/** How high a street lamp hangs. */
export const LAMP_H = 5.1;

export interface Lamp { x: number; z: number; /** What it gives here, 0 to 1. */ level: number }

/** How far along the ground a point `h` up is thrown by a lamp `d` away. Pure; the shader has the same. */
export function thrown(d: number, h: number): number {
  const up = Math.min(Math.max(0, h), LAMP_H * 0.72);
  return (d * up) / (LAMP_H - up);
}

/**
 * Who throws a shadow: those near enough to be seen, and no more than `most` of them. The reach shrinks while there are
 * too many and grows again after. The lamps are looked up by the square meter and kept for a while, as they stand still.
 */
export class Lamps {
  private reach: number;
  private given = 0;
  private age = 0;
  private readonly known = new Map<number, Lamp | null>();

  constructor(private readonly far: number, private readonly most: number, private readonly find: (x: number, z: number) => Lamp | null) { this.reach = far; }

  /** Once a frame, before anyone asks. */
  turn(dt: number): void {
    // Holds still when there are just enough: growing on, it would let one too many in every other moment.
    if (this.given > this.most) this.reach *= 0.88;
    else if (this.given < this.most) this.reach = Math.min(this.far, this.reach + dt * 3);
    this.given = 0;
    if ((this.age += dt) > 3) { this.age = 0; this.known.clear(); }
  }

  /** The lamp for someone at a place, `off` meters from the player (who always has one). */
  at(x: number, z: number, off: number): Lamp | null {
    if (off > this.reach) return null;
    const key = Math.round(x) * 8192 + Math.round(z);
    let lamp = this.known.get(key);
    if (lamp === undefined) this.known.set(key, (lamp = this.find(x, z)));
    if (lamp) this.given++;
    return lamp;
  }
}

export class Cast {
  private readonly lamp = { value: new Vector3() };
  private readonly how = { value: new Vector4() };
  private readonly material: MeshBasicMaterial;
  private readonly parts: Mesh[] = [];
  private from: Lamp | null = null;
  private dark = 0;

  /** @param held what is in the hands throws one too. */
  constructor(held: Held | null = null) {
    const m = (this.material = new MeshBasicMaterial({
      // Both sides in one go: the stencil lets each spot be darkened once, whichever comes first.
      transparent: true, depthWrite: false, side: 2, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -3,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
      stencilWrite: true, stencilRef: 1, stencilFunc: NotEqualStencilFunc, stencilZPass: ReplaceStencilOp,
    }));
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uLamp = this.lamp;
      shader.uniforms.uHow = this.how;
      if (held) {
        shader.uniforms.uProp = held.prop;
        shader.uniforms.uHas = held.has;
        shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aFace;\n${HELD_VERTEX.head}`).replace('#include <skinning_vertex>', `#include <skinning_vertex>${HELD_VERTEX.body.replace('HELD_NORMAL', '')}`);
      }
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uLamp;\nuniform vec4 uHow;\nvarying float vThrown;')
        .replace('#include <project_vertex>', `
vec4 flatAt = modelMatrix * vec4(transformed, 1.0);
float up = clamp(flatAt.y - uHow.x, 0.0, uLamp.y * 0.72);
vec2 away = (flatAt.xz - uLamp.xz) * up / (uLamp.y - up);
flatAt.xz += away;
flatAt.y = uHow.x + 0.014;
vThrown = length(away);
vec4 mvPosition = viewMatrix * flatAt;
gl_Position = projectionMatrix * mvPosition;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec4 uHow;\nvarying float vThrown;')
        // Sharp at the feet, and thinner the further out, where the lamp's own width eats it.
        .replace('#include <dithering_fragment>', 'gl_FragColor = vec4(0.0, 0.0, 0.0, uHow.y * mix(1.0, 0.12, smoothstep(0.3, 6.5, vThrown)));');
    };
    m.customProgramCacheKey = () => (held ? 'cast-held' : 'cast');
  }

  /** Something that throws one: the figure, or what it carries. */
  add(mesh: Mesh): void {
    let shadow: Mesh;
    if ((mesh as SkinnedMesh).isSkinnedMesh) {
      const from = mesh as SkinnedMesh, s = new SkinnedMesh(from.geometry, this.material);
      s.bind(from.skeleton, from.bindMatrix);
      s.position.copy(from.position); s.quaternion.copy(from.quaternion); s.scale.copy(from.scale);
      from.parent!.add(s);
      shadow = s;
    } else mesh.add((shadow = new Mesh(mesh.geometry, this.material)));
    shadow.name = 'cast';
    shadow.frustumCulled = false;
    shadow.renderOrder = 1;
    shadow.visible = false;
    this.parts.push(shadow);
  }

  /** Every frame: the lamp that lights them most (null for none), and the ground's height there. */
  update(dt: number, lamp: Lamp | null, ground: number): void {
    const same = lamp && this.from && Math.hypot(lamp.x - this.from.x, lamp.z - this.from.z) < 0.5;
    if (same) this.from!.level = lamp.level;
    // From one lamp to the next it fades out and in again.
    const to = same ? Math.min(0.72, lamp.level * 1.5) : 0;
    this.dark += (to - this.dark) * (1 - Math.exp(-dt * 9));
    if (!same && this.dark < 0.03) this.from = lamp ? { ...lamp } : null;
    const on = this.dark > 0.02 && this.from !== null;
    for (const p of this.parts) p.visible = on;
    if (!on) return;
    this.lamp.value.set(this.from!.x, LAMP_H, this.from!.z);
    this.how.value.set(ground, this.dark, 0, 0);
  }

  dispose(): void { this.material.dispose(); }
}
