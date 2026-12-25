// What a fight leaves on someone: an eye that swells and darkens, blood from the nose, clothes soaked by the rain and
// soiled where they lay, and a leg that will not carry as it did. Drawn by the figure's own shader (`face.ts` the face,
// `evening/light.ts` the clothes), so it costs nothing more to draw.

import { Quaternion, Vector3, Vector4, type Bone } from 'three';

export type Side = 'left' | 'right' | 'nose';

/** Where in the face a blow took that drove the head along (`x`, `z`), on one who faces `yaw`; null from behind. Pure. */
export function landed(x: number, z: number, yaw: number): Side | null {
  // To their own left, and forward.
  const left = x * Math.cos(yaw) - z * Math.sin(yaw), ahead = x * Math.sin(yaw) + z * Math.cos(yaw);
  if (ahead > 0.45) return null;
  return left < -0.3 ? 'left' : left > 0.3 ? 'right' : 'nose';
}

/** How wet clothes are after `dt` more seconds: `wet` how hard it rains on them (0 dries them). Pure. */
export const soaked = (now: number, wet: number, dt: number): number => (wet > now ? Math.min(wet, now + dt * wet / 80) : Math.max(wet, now - dt / 300));

/** How much sooner the good leg comes down while the other is spared: a share of the pace. */
const SPARES = 0.42;
/** One who limps: `cycle` of the legs (the left stands under the body at 0) as it goes by, hurried over the bad leg. Pure. */
export function limped(cycle: number, much: number, leg: 'l' | 'r'): { cycle: number; ahead: number; on: number } {
  const at = (cycle - (leg === 'l' ? 0 : 0.5)) * Math.PI * 2, ahead = (SPARES * much * Math.sin(at)) / (Math.PI * 2);
  // `ahead` in turns of the legs: the body goes that much further along, so that the foot on the ground stays there.
  return { cycle: (((cycle + ahead) % 1) + 1) % 1, ahead, on: Math.max(0, Math.cos(at)) * much };
}

const Q = new Quaternion(), D = new Vector3();

export class Scars {
  /** Left eye, right eye, the nose's blood, and the lip: 0 to 1. */
  readonly face = { value: new Vector4(0, 0, 0, 0) };
  /** How soaked, how soiled, and which side of the body it is that is soiled (x and z as it was modelled). */
  readonly cloth = { value: new Vector4(0, 0, 0, 0) };
  readonly limp: { leg: 'l' | 'r'; much: number } = { leg: 'l', much: 0 };
  /** One of the dead: they neither bruise nor heal, and have a gait of their own. */
  numb = false;
  /** What the face will look like in a while: a bruise comes slowly. */
  private readonly comes = new Vector4(0, 0, 0, 0);

  constructor(private readonly chest: Bone, private readonly bind: Quaternion, private readonly random: () => number = Math.random) {}

  /** Struck in the face, the head driven along (`x`, `z`). */
  struck(x: number, z: number, yaw: number, bloody: boolean, much = 0.5): void {
    const side = landed(x, z, yaw), { comes: c } = this;
    if (this.numb || !side) return;
    if (side === 'left') c.x = Math.min(1, c.x + much);
    else if (side === 'right') c.y = Math.min(1, c.y + much);
    if (!bloody) return;
    if (side === 'nose') c.z = Math.min(1, c.z + much * 1.2);
    else { c.w = Math.min(1, c.w + much * 0.8); if (this.random() < 0.4) c.z = Math.min(1, c.z + much * 0.6); }
  }

  /** A leg has taken it: 0 to 1. */
  lame(much: number): void {
    if (this.numb) return;
    if (this.limp.much < 0.05) this.limp.leg = this.random() < 0.5 ? 'l' : 'r';
    this.limp.much = Math.min(1, Math.max(this.limp.much, much));
  }

  /** Lies on the ground, `wet` as it is: what is down is soaked and soiled. */
  lies(dt: number, wet: number): void {
    const c = this.cloth.value, k = 1 - Math.exp(-dt * 2.2);
    this.chest.getWorldQuaternion(Q).multiply(this.bind).invert();
    D.set(0, -1, 0).applyQuaternion(Q);
    const flat = Math.hypot(D.x, D.z);
    if (flat < 0.4) return;
    c.y += (0.45 + 0.55 * wet - c.y) * k * (c.y < 0.45 + 0.55 * wet ? 1 : 0);
    c.z += (D.x / flat - c.z) * k;
    c.w += (D.z / flat - c.w) * k;
  }

  /** Every frame: `rain` how wet it is where they are, 0 under an umbrella or a roof. */
  update(dt: number, rain: number): void {
    const f = this.face.value, { comes: to, limp } = this, c = this.cloth.value;
    c.x = soaked(c.x, rain, dt);
    // The rain takes the worst of the dirt with it.
    c.y = Math.max(0, c.y - (dt * (0.3 + rain)) / 260);
    if (this.numb) return;
    f.x += (to.x - f.x) * (1 - Math.exp(-dt / 5));
    f.y += (to.y - f.y) * (1 - Math.exp(-dt / 5));
    f.z += (to.z - f.z) * (1 - Math.exp(-dt / 2.2));
    f.w += (to.w - f.w) * (1 - Math.exp(-dt / 1.5));
    to.x = Math.max(0, to.x - dt / 420);
    to.y = Math.max(0, to.y - dt / 420);
    to.z = Math.max(0, to.z - dt * (0.4 + rain) / 160);
    to.w = Math.max(0, to.w - dt / 260);
    limp.much = Math.max(0, limp.much - dt / 130);
  }

  /** Seen to: `much` of it gone. */
  dressed(much: number): void { this.comes.multiplyScalar(1 - much); this.limp.much *= 1 - much; }

  /** As if nothing had happened. */
  heal(): void { this.comes.set(0, 0, 0, 0); this.face.value.set(0, 0, 0, 0); this.cloth.value.set(this.cloth.value.x, 0, 0, 0); this.limp.much = 0; }
}
