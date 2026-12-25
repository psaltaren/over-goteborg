// The evening look, all of it behind `?kvall`: the light map, the facades, the names lit over the doors, the wet street and the picture's
// last pass. It follows the dark and the rain by itself, so it could follow the real city's; without `?kvall` none of
// this is loaded and the game looks as it did.

import { Color, Group, type MeshBasicMaterial, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { setOpenPatch } from '../../world/section';
import type { Tiles } from '../tiles';
import type { Trams } from '../trams';
import type { Sky } from '../../world/sky';
import { beamMaterial, EveningHouses } from './houses';
import { LightMap, lit, uniforms } from './light';
import type { Hud } from '../../hud';
import type { Physics } from '../../physics';
import type { Player } from '../../player';
import type { AudioOut } from '../../sfx';
import { letters } from '../osm/signs.json';
import { LETTERING } from '../real/looks';
import { Rider } from './rider';
import { EveningSounds } from './sounds';
import { EveningPost } from './post';
import { facadeSheet } from '../real/sheet';
import { AIR, GRIM } from './style';

export class Evening {
  /** The night sky's colours, for `Sky`. */
  readonly night: { zenith: Color; horizon: Color };
  readonly fog: { near: number; far: number };
  readonly lights: LightMap;
  /** The player seen from behind, his scooter and his errand. */
  rider: Rider | null = null;
  private readonly sounds = new EveningSounds();
  private readonly post: EveningPost;

  /** Before anything in the open is built: its materials are patched as they are made. */
  constructor(private readonly scene: Scene, tiles: Tiles, phone: boolean, grim = false) {
    // The hunt's city is rougher (`light.ts`), but on phones it is the evening's own.
    const rough = grim && !phone, air = grim ? GRIM : AIR;
    this.night = { zenith: new Color(air.zenith), horizon: new Color(air.horizon) };
    this.fog = air.fog;
    uniforms.uGrit.value = rough ? 1 : 0;
    uniforms.uShade.value.fromArray(air.shade);
    this.lights = new LightMap(phone ? 512 : 1024);
    const sheet = facadeSheet(phone);
    setOpenPatch((m, layer) => lit(m, layer === 'ground' ? 'open' : layer === sheet ? 'facade' : 'plain'));
    tiles.sunk = grim;
    tiles.look = (seed) => new EveningHouses(seed, this.lights);
    // The big letters on the houses throw their colour on the street and the wall behind them.
    this.lights.add(LETTERING.map((l, i) => {
      const [ax, az, bx, bz, nx, nz] = letters[i];
      return { x: (ax + bx) / 2 + nx * 3, z: (az + bz) / 2 + nz * 3, r: l.at === 'roof' ? 20 : 14, colour: Number.parseInt(l.glow.slice(1), 16), power: l.at === 'roof' ? 0.6 : 1 };
    }));
    this.post = new EveningPost(phone, rough, grim);
  }

  /** The trams, and whatever else is painted and moves, in the same light. */
  light(material: MeshBasicMaterial): void {
    lit(material, 'plain');
  }

  addRider(physics: Physics, player: Player, hud: Hud): Rider {
    const group = new Group();
    group.name = 'evening-rider';
    this.scene.add(group);
    return (this.rider = new Rider(group, physics, player, hud));
  }

  hear(out: AudioOut | null, x: number, z: number): void {
    this.sounds.update(out, this.rider?.scooter?.speed ?? null, uniforms.uWet.value, uniforms.uEvening.value, x, z);
  }

  addTrams(trams: Trams): void {
    trams.patchMaterials((m) => this.light(m));
  }

  /**
   * Every frame. `dark` from 0 by day to 1 at night, `wet` as hard as it rains (the street dries slowly), the player at
   * (`x`, `z`); `under` the street none of it shows.
   */
  update(dt: number, dark: number, wet: number, sky: Sky, x: number, z: number, still: boolean, under: boolean): void {
    const u = uniforms;
    u.uTime.value += dt;
    u.uEvening.value = under ? 0 : dark;
    const to = under ? 0 : wet;
    u.uWet.value += (to - u.uWet.value) * (u.uTime.value < 1 || under ? 1 : 1 - Math.exp(-dt / (to > u.uWet.value ? 6 : 60)));
    u.uHorizon.value.copy(sky.horizon);
    beamMaterial().color.setScalar(u.uEvening.value * (0.35 + 0.65 * u.uWet.value));
    this.lights.update(x, z);
    this.post.sky(sky.zenith, still);
  }

  render(renderer: WebGLRenderer, camera: PerspectiveCamera, fog: { near: number; far: number }): void {
    this.post.render(renderer, this.scene, camera, fog);
  }
}
