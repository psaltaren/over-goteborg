// "Sista leveransen": the hunt through the rainy city, behind `?jakt`. Everything it needs is loaded with it, so the
// game without it is as it was. This holds its parts together: the player's own figure and body, what lies on the
// ground, and (as they come) the hunter, the story and the traffic.

import { Group, Vector3, type Scene } from 'three';
import type { Hud } from '../../hud';
import { text } from '../../i18n/text';
import type { Physics } from '../../physics';
import type { Player } from '../../player';
import { settings } from '../../settings';
import type { AudioOut } from '../../sfx';
import { inFootprint, type Footprint } from '../aside';
import { uniforms, type LightMap } from '../evening/light';
import type { Rider, Stand } from '../evening/rider';
import { STREET_Y, type Pt } from '../geo';
import type { DrawnTram, Trams } from '../trams';
import type { CityWorld } from '../world';
import { Body, type Blow } from './body';
import { Marks, type Follower } from './marks';
import { Ground, OPEN, type WalkFile } from './nav';
import { Panel } from './panel';
import { people, type Person } from './person';
import { HuntSounds } from './sounds';
import walkUrl from './walk.json?url';

export interface Stage {
  root: HTMLElement; scene: Scene; physics: Physics; player: Player; hud: Hud; rider: Rider;
  lights: LightMap; world: CityWorld; trams: Trams | null; touchMode: boolean; debug: boolean;
}

/** Walking and running in the hunt, against the game's own quick pace; and sneaking. */
const PACE = 0.78, SNEAK = 0.34;
/** A tram slower than this only makes one step aside, as in the city without the hunt. */
const DEADLY = 2.2;

export class Hunt implements Stand {
  readonly group = new Group();
  readonly marks: Marks;
  readonly panel: Panel;
  readonly sounds = new HuntSounds();
  ground!: Ground;
  me!: Person;
  body!: Body;
  target: Pt | null = null;
  status = '';
  sneaking = false;
  /** How fast time runs. */
  tempo = 1;
  /** Where one wakes up after the worst. */
  checkpoint: { at: Pt; yaw: number };
  /** Debug: sets the camera itself after everything else, for pictures. */
  debugCam: (() => void) | null = null;
  private waking = false;
  private readonly was = new Vector3();
  private readonly shade: Follower;

  constructor(readonly stage: Stage) {
    this.group.name = 'hunt';
    stage.scene.add(this.group);
    this.marks = new Marks(this.group, stage.touchMode ? 160 : 320, stage.touchMode ? 60 : 160, (x, _y, z) => stage.rider.groundAt(x, z));
    this.shade = this.marks.follow('shade');
    this.panel = new Panel(stage.root);
    const { feet, yaw } = stage.player;
    this.checkpoint = { at: [feet.x, feet.z], yaw };
  }

  /** The camera is this one's while the player lies there, or when pictures are taken. */
  get camera(): boolean { return this.body.down !== null || this.debugCam !== null; }

  async ready(): Promise<this> {
    const { stage } = this;
    const [[me], file] = await Promise.all([people(['du']), fetch(walkUrl).then((r) => r.json() as Promise<WalkFile>)]);
    this.ground = new Ground(file);
    this.me = me();
    this.group.add(this.me.root);
    this.body = new Body(this.me, this.marks, this.sounds, {
      ground: (x, z) => stage.rider.groundAt(x, z),
      open: (x, z) => this.ground.open(x, z),
      boxes: () => this.boxes(),
      sight: (from, to) => this.sight(from, to),
    });
    stage.rider.stand = this;
    window.addEventListener('keydown', (e) => {
      if (e.repeat || !stage.player.enabled || (e.target instanceof HTMLElement && e.target.closest('button, input, select, textarea, a'))) return;
      if (e.code === 'KeyC') this.sneaking = !this.sneaking;
      if (settings.action(e.code) === 'punch') this.punch();
    });
    if (stage.touchMode) this.panel.buttons([{ label: text.jakt.sneak, press: () => (this.sneaking = !this.sneaking) }, { label: text.jakt.punch, press: () => this.punch() }]);
    if (!stage.debug) this.panel.warn((blood) => { this.marks.bloody = blood; stage.hud.resumeButton.click(); });
    this.marks.bloody = this.panel.blood || stage.debug;
    return this;
  }

  /** What drives near the player, as boxes. */
  private boxes(): Footprint[] {
    const out: Footprint[] = [];
    for (const t of this.stage.trams?.drawn ?? []) { if (t.distance > 40) break; out.push(...t.sections); }
    return out;
  }

  /** How far one sees from one point toward another before a wall, 0 to 1 (1 is all the way). */
  sight(from: Vector3, to: Vector3): number {
    const { physics, player } = this.stage;
    const d = from.distanceTo(to);
    if (d < 0.01) return 1;
    const ray = new physics.R.Ray(from, { x: (to.x - from.x) / d, y: (to.y - from.y) / d, z: (to.z - from.z) / d });
    const hit = physics.world.castRay(ray, d, true, undefined, undefined, player.collider);
    return hit ? hit.timeOfImpact / d : 1;
  }

  /** The player is struck: thrown to the ground, or worse. */
  strike(blow: Blow): void {
    const { rider, player } = this.stage;
    if (this.body.down || this.waking) return;
    rider.stepOff();
    this.sneaking = false;
    this.me.riding = false;
    player.enabled = false;
    player.resetInput();
    this.body.strike(blow, player.camera);
  }

  punch(): void {
    if (this.body.down || this.body.rising || this.stage.rider.scooter || this.me.busy) return;
    this.me.play('punch', false, 1.35);
    this.sounds.play('whoosh');
  }

  draw(dt: number, at: { x: number; y: number; z: number; yaw: number; speed: number; riding: boolean; visible: boolean }): void {
    const { me, body } = this;
    if (body.down) {
      me.root.visible = true;
      body.fall(dt, dt / this.tempo, this.stage.player.camera);
      const h = body.down.middleOfHips;
      this.shade.set(h.x, Math.min(h.y, STREET_Y + 0.3), h.z, 0.75, 0.75, 0, 0.55);
      return;
    }
    me.root.visible = at.visible;
    me.root.position.set(at.x, at.y, at.z);
    me.root.rotation.y = at.yaw;
    me.riding = at.riding;
    me.sneaking = this.sneaking || body.rising;
    me.update(dt, at.speed);
    this.shade.set(at.x, at.y, at.z, 0.42, 0.42, 0, at.visible ? 0.6 : 0);
    body.walk(dt, Math.min(1, Math.hypot(at.x - this.was.x, at.z - this.was.z)));
    this.was.set(at.x, at.y, at.z);
  }

  /** A tram is about to run into the player, or has: whether the hunt deals with it. */
  tram({ tram, section }: { tram: DrawnTram; section: Footprint }): boolean {
    const v = tram.state.speed, fast = Math.abs(v);
    if (this.body.down || this.waking) return true;
    if (fast < DEADLY) return false;
    const { x, z } = this.stage.player.feet;
    if (inFootprint(section, x, z, 0.32)) {
      const way = Math.sign(v), across = Math.sign(-(x - section.x) * section.dz + (z - section.z) * section.dx) || 1;
      const k = Math.min(12, fast) * 1.05;
      this.strike({ x: (section.dx * way * k) - section.dz * across * 1.6, y: 2.4 + k * 0.12, z: (section.dz * way * k) + section.dx * across * 1.6, damage: fast > 5 ? 100 : 60, low: false });
    }
    return true;
  }

  update(dt: number, _now: { aboard: boolean; under: boolean; daylight: number }): void {
    const { player } = this.stage, { body } = this;
    this.tempo = body.tempo;
    player.pace = this.sneaking || body.rising ? SNEAK : PACE * (body.health < 40 ? 0.86 : 1);
    if (body.down && body.still && !this.waking) {
      if (body.dead) this.wake();
      else this.stand();
    }
    this.panel.feel(Math.min(1, Math.max(0, (75 - body.health) / 75)), 0);
    this.marks.update(dt, uniforms.uWet.value);
    this.debugCam?.();
  }

  /** On one's feet again where one lies. */
  private stand(): void {
    const { player } = this.stage, h = this.body.down!.middleOfHips;
    const near = this.ground.nearest(h.x, h.z, 7, OPEN), c = near < 0 ? this.ground.nearest(h.x, h.z, 7) : near, [x, z] = c < 0 ? this.checkpoint.at : this.ground.at(c);
    this.body.rise(1.1, () => this.put(x, z, player.yaw));
    player.enabled = true;
  }

  private put(x: number, z: number, yaw: number): void {
    const { player, rider } = this.stage;
    player.teleport(new Vector3(x, rider.groundAt(x, z) + 0.03, z), yaw);
    this.me.root.position.copy(player.feet);
    this.was.copy(player.feet);
  }

  /** The dark, and then the last safe place. */
  private wake(): void {
    const { hud, player, world } = this.stage;
    this.waking = true;
    void hud.blackout(() => {
      const { at, yaw } = this.checkpoint;
      this.body.rise(0.01, () => this.put(at[0], at[1], yaw));
      this.body.health = 62;
      world.ensureBuilt(at[0], at[1], 150);
      player.enabled = true;
      hud.say(text.jakt.wake, 6);
    }).finally(() => { this.waking = false; });
  }

  hear(out: AudioOut | null, dt: number): void {
    this.sounds.spent = Math.max(0, Math.min(1, (70 - this.body.health) / 70));
    this.sounds.update(out, dt);
  }
}
