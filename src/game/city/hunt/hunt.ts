// "Sista leveransen": the hunt through the rainy city, behind `?jakt`. Everything it needs is loaded with it, so the
// game without it is as it was. This holds its parts together: the player's own figure and body, what lies on the
// ground, and (as they come) the hunter, the story and the traffic.

import { Group, Vector3, type Mesh, type Scene } from 'three';
import type { Hud } from '../../hud';
import { text } from '../../i18n/text';
import type { Physics } from '../../physics';
import type { Player } from '../../player';
import { settings } from '../../settings';
import type { AudioOut } from '../../sfx';
import { inFootprint, type Footprint } from '../aside';
import { uniforms, type LightMap } from '../evening/light';
import type { Rider, Stand } from '../evening/rider';
import { Turbo } from '../evening/scooter';
import { STREET_Y, type Pt } from '../geo';
import type { DrawnTram, Trams } from '../trams';
import type { CityWorld } from '../world';
import { PICKUP } from '../evening/delivery';
import { Actor, type Around } from './actor';
import { Body, type Blow } from './body';
import { CarModels } from './cars';
import { blowOf, Crowd } from './crowd';
import { apart, BLOW, BUMP, Fighter, GRIT, Grip, TACKLE, type Bodied } from './fight';
import { Hunter, noiseOf } from './hunter';
import { reach } from './limb';
import { Marks, type Follower } from './marks';
import { Ground, OPEN, SHUT, type WalkFile } from './nav';
import { Panel } from './panel';
import { people, type Person } from './person';
import { HuntSounds } from './sounds';
import { Story, type Beat, type Message } from './story';
import { bag, parcel, uniform } from './things';
import { Car, CAR, Driving, Streets, Traffic, type Soul, type World } from './traffic';
import { Wanted } from './wanted';
import walkUrl from './walk.json?url';

export interface Stage {
  root: HTMLElement; scene: Scene; physics: Physics; player: Player; hud: Hud; rider: Rider;
  lights: LightMap; world: CityWorld; trams: Trams | null; touchMode: boolean; debug: boolean;
}

/** Walking and running in the hunt, against the game's own quick pace; and sneaking. */
const PACE = 0.78, SNEAK = 0.34;
/** Running flat out lasts this many seconds, and comes back over so many; winded one runs this much slower. */
const BREATH = { out: 13, back: 9, winded: 0.76 };
/** An arm's length: caught, or struck. */
const REACH = 1.25;
/** A tram slower than this only makes one step aside, as in the city without the hunt. */
const DEADLY = 2.2;

const EYE = new Vector3(), CHEST = new Vector3();
const over = (s: Story): boolean => s.chapter === 'done' || s.chapter === 'label' || s.chapter === 'lost';

export class Hunt implements Stand {
  readonly group = new Group();
  readonly marks: Marks;
  readonly panel: Panel;
  readonly sounds = new HuntSounds();
  ground!: Ground;
  me!: Person;
  body!: Body;
  story = new Story();
  hunter!: Hunter;
  mira!: Actor;
  /** Whether the hunter is about at all. */
  about = false;
  traffic!: Traffic;
  crowd: Crowd | null = null;
  readonly wanted = new Wanted();
  /** The car the player sits in, and how it goes. */
  car: Car | null = null;
  driving: Driving | null = null;
  private models!: CarModels;
  private readonly marked = new Set<Car>();
  private readonly heights = new Map<Car, number>();
  private readonly out: World = { x: 0, z: 0, souls: [], trams: [], visible: (x, z) => this.visible(x, z) };
  private readonly back = new Vector3();
  private near: Car | null = null;
  /** Breath left, 0 to 1. */
  breath = 1;
  caught = 0;
  status = '';
  sneaking = false;
  /** How fast time runs. */
  tempo = 1;
  /** Where one wakes up after the worst. */
  checkpoint: { at: Pt; yaw: number };
  /** Debug: sets the camera itself after everything else, for pictures. */
  debugCam: (() => void) | null = null;
  private waking = false;
  private look = 0;
  private sight1 = false;
  private shout = 5;
  private struck = false;
  /** Held fast by the one in the raincoat. */
  grip: Grip | null = null;
  /** The arms up before the face: as long as the key is down, or this many seconds after a tap on the phone. */
  private guardKey = false;
  private guardFor = 0;
  /** Seconds one is slowed after running into someone. */
  private bumped = 0;
  /** Whom one has already answered for having hit. */
  private readonly beaten = new WeakSet<Actor>();
  /** Who touched last frame, so that a push counts once. */
  private touching = new Set<Actor>();
  private readonly turbo = new Turbo();
  private readonly box: Mesh = parcel();
  private readonly was = new Vector3();
  private readonly shade: Follower;

  constructor(readonly stage: Stage) {
    this.group.name = 'hunt';
    stage.scene.add(this.group);
    this.marks = new Marks(this.group, stage.touchMode ? 160 : 320, stage.touchMode ? 60 : 160, (x, _y, z) => stage.rider.groundAt(x, z));
    this.shade = this.marks.follow('shade');
    this.panel = new Panel(stage.root);
    const { feet, yaw } = stage.player;
    this.checkpoint = this.first = { at: [feet.x, feet.z], yaw };
  }

  get target(): Pt | null { return this.story.target; }

  /** The camera is this one's while the player lies there, or when pictures are taken. */
  get camera(): boolean { return this.body.down !== null || this.debugCam !== null || this.driving !== null; }

  async ready(): Promise<this> {
    const { stage } = this;
    const [[me, mira], file] = await Promise.all([people(['du', 'mira']), fetch(walkUrl).then((r) => r.json() as Promise<WalkFile>)]);
    this.ground = new Ground(file);
    this.me = me();
    this.group.add(this.me.root);
    this.body = new Body(this.me, this.marks, this.sounds, {
      ground: (x, z) => stage.rider.groundAt(x, z),
      open: (x, z) => this.ground.open(x, z),
      boxes: () => this.boxes(),
      sight: (from, to) => this.sight(from, to),
    });
    // The bag hangs from the shoulders, whichever way the bone there points.
    const sack = bag(), chest = this.me.bones.get('spine_03')!;
    this.me.root.updateWorldMatrix(true, true);
    this.me.root.add(sack);
    sack.position.set(0, this.me.root.worldToLocal(chest.getWorldPosition(new Vector3())).y + 0.03, -0.13);
    chest.attach(sack);
    this.box.position.set(PICKUP[0], stage.rider.groundAt(...PICKUP), PICKUP[1]);
    this.group.add(this.box);
    this.hunter = new Hunter(Math.random, (from, near, far) => this.ground.somewhere(from[0], from[1], near, far, Math.random));
    this.mira = new Actor(this.group, mira(), this.ground, this.marks, this.sounds, { height: (x, z) => stage.rider.groundAt(x, z), boxes: () => this.boxes() }, ...PICKUP);
    this.models = new CarModels(this.group, stage.touchMode ? 8 : 14, this.marks);
    this.traffic = new Traffic(new Streets(this.ground), stage.touchMode ? 5 : 10);
    // The others come as they are loaded: nobody waits for them.
    void people(['man1', 'kvinna1', 'man2', 'kvinna2', 'polis']).then((makers) => {
      const around: Around = { height: (x, z) => stage.rider.groundAt(x, z), boxes: () => this.boxes() };
      this.crowd = new Crowd({ group: this.group, ground: this.ground, marks: this.marks, sounds: this.sounds, around, visible: (x, z) => this.visible(x, z), light: (x, z) => stage.lights.levelAt(x, z), blow: (by) => this.hurtBy(by) }, makers.slice(0, 4), () => uniform(makers[4]()), stage.touchMode ? 3 : 9);
    });
    this.mira.fighter = new Fighter(GRIT.mira);
    this.me.pose = () => this.guardPose();
    // Hurt before it all began.
    this.mira.wounded = true;
    this.mira.person.blood.value = this.marks.bloody ? 0.26 : 0;
    stage.rider.stand = this;
    stage.rider.turbo = this.turbo;
    window.addEventListener('keydown', (e) => {
      if (e.repeat || !stage.player.enabled || (e.target instanceof HTMLElement && e.target.closest('button, input, select, textarea, a'))) return;
      if (e.code === 'KeyC') this.sneaking = !this.sneaking;
      if (e.code === 'KeyF') this.guardKey = true;
      if (settings.action(e.code) === 'punch') this.punch();
    });
    window.addEventListener('keyup', (e) => { if (e.code === 'KeyF') this.guardKey = false; });
    window.addEventListener('blur', () => { this.guardKey = false; });
    if (stage.touchMode) this.panel.buttons([{ label: text.jakt.sneak, press: () => (this.sneaking = !this.sneaking) }, { label: text.jakt.punch, press: () => this.punch() }, { label: text.jakt.guard, press: () => { this.guardFor = 1.3; } }]);
    if (!stage.debug) this.panel.warn((blood) => { this.marks.bloody = blood; stage.hud.resumeButton.click(); });
    this.marks.bloody = this.panel.blood || stage.debug;
    return this;
  }

  /** What drives near the player, as boxes. */
  private boxes(): Footprint[] {
    const out: Footprint[] = [];
    for (const t of this.stage.trams?.drawn ?? []) { if (t.distance > 40) break; out.push(...t.sections); }
    const { feet } = this.stage.player;
    for (const c of this.traffic?.cars ?? []) if (c !== this.car && Math.hypot(c.x - feet.x, c.z - feet.z) < 40) out.push(c.foot);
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

  /** Whether the player would see someone at a place. */
  private visible(x: number, z: number): boolean {
    const { camera } = this.stage.player, dx = x - camera.position.x, dz = z - camera.position.z, d = Math.hypot(dx, dz);
    camera.getWorldDirection(CHEST);
    if (d > 4 && (dx * CHEST.x + dz * CHEST.z) / d < 0.45) return false;
    return d < 170 && this.sight(EYE.copy(camera.position), CHEST.set(x, STREET_Y + 1.5, z)) > 0.98;
  }

  /** The player is struck: thrown to the ground, or worse. */
  strike(blow: Blow): void {
    const { rider, player } = this.stage;
    if (this.body.down || this.waking) return;
    rider.stepOff();
    this.getOut();
    this.sneaking = false;
    this.me.riding = false;
    player.enabled = false;
    player.resetInput();
    this.body.strike(blow, player.camera);
  }

  /** Whether the arms are up. */
  get guarding(): boolean {
    return (this.guardKey || this.guardFor > 0) && !this.body.down && !this.body.rising && !this.driving && !this.stage.rider.scooter && !this.grip && !this.me.busy;
  }

  private raised = 0;
  /** Both forearms before the face, over whatever the legs do. */
  private guardPose(): void {
    this.raised += ((this.guarding ? 1 : 0) - this.raised) * 0.3;
    if (this.raised < 0.05) return;
    const { me } = this;
    me.root.updateWorldMatrix(true, true);
    for (const [side, x] of [['l', 0.1], ['r', -0.1]] as const) {
      const hand = me.bones.get(`hand_${side}`)!, now = me.root.worldToLocal(hand.getWorldPosition(new Vector3()));
      reach(me.bones.get(`upperarm_${side}`)!, me.bones.get(`lowerarm_${side}`)!, hand, me.root.localToWorld(now.lerp(new Vector3(x, 1.52, 0.3), this.raised)));
    }
  }

  /** Someone the player struck strikes back. */
  private hurtBy(by: Actor): void {
    const { body, me, marks, stage } = this, { feet } = stage.player;
    if (body.down || body.rising || this.waking || this.driving) return;
    const way = { x: Math.sin(by.walker.yaw), z: Math.cos(by.walker.yaw) };
    // Arms up help only against what comes from the front.
    const yaw = me.root.rotation.y, held = this.guarding && way.x * Math.sin(yaw) + way.z * Math.cos(yaw) < -0.2;
    this.sounds.play('punch', undefined, held ? 0.5 : 1);
    body.health = Math.max(8, body.health - (held ? BLOW.guarded : BLOW.damage));
    if (held) return;
    stage.rider.stepOff();
    if (body.health < 20) { by.fighter.calm(); this.strike({ x: way.x * 2.4, y: 1.3, z: way.z * 2.4, damage: 1, low: false }); return; }
    me.play('hit', false, 1.3);
    this.bumped = 0.3;
    marks.spray(feet.x, feet.y + 1.5, feet.z, way, 16, 1.8);
    if (marks.bloody) me.blood.value = Math.min(0.6, me.blood.value + 0.05);
  }

  /** Nobody stands in anybody: pushed apart, and knocked about if it went fast. */
  private bodies(dt: number, away: boolean): void {
    const { player, rider } = this.stage, { feet } = player, { body, mira } = this;
    this.bumped = Math.max(0, this.bumped - dt);
    this.guardFor = Math.max(0, this.guardFor - dt);
    const others = [...(this.crowd?.everyone() ?? []), ...(this.about ? [mira] : [])].filter((a) => !a.doll);
    const spots = new Map<Bodied, Actor>();
    for (const a of others) spots.set({ x: a.walker.x, z: a.walker.z, firm: a === mira || this.crowd!.police.includes(a) ? 0.3 : 0 }, a);
    const me: Bodied = { x: feet.x, z: feet.z, firm: 0.5 };
    const here = !away && !body.down && !this.waking && !this.driving && Math.abs(feet.y - STREET_Y) < 2.5;
    const met = apart([...spots.keys(), ...(here ? [me] : [])], (x, z) => this.ground.open(x, z));
    for (const [s, a] of spots) { a.walker.x = s.x; a.walker.z = s.z; }
    if (here && (me.x !== feet.x || me.z !== feet.z)) player.carry(CHEST.set(me.x - feet.x, 0, me.z - feet.z));
    const now = new Set<Actor>();
    for (const [p, q] of met) {
      const a = q === me ? spots.get(p) : undefined;
      if (!a) continue;
      now.add(a);
      if (this.touching.has(a) || this.grip || a.helpless) continue;
      const dx = a.walker.x - feet.x, dz = a.walker.z - feet.z, d = Math.hypot(dx, dz) || 1, way = { x: dx / d, z: dz / d };
      const yaw = this.me.root.rotation.y, fast = (rider.scooter ? Math.abs(rider.scooter.speed) : dt > 0 ? player.stepped / dt : 0) * Math.max(0, way.x * Math.sin(yaw) + way.z * Math.cos(yaw));
      if (fast > TACKLE) {
        // The one in the raincoat keeps their feet: they came for you.
        if (a === mira) a.stagger(way, 1.1, false);
        else a.strike({ x: way.x * fast * 0.5, y: 0.9, z: way.z * fast * 0.5, damage: 0, low: false }, 2.5);
        this.sounds.play('hit', undefined, 0.8);
        this.me.play('hit', false, 1.4);
        this.bumped = 0.75;
        rider.stepOff();
      } else if (fast > BUMP) {
        a.stagger(way, 0.45, false);
        this.sounds.play('hit', undefined, 0.35);
        this.bumped = 0.35;
      }
    }
    this.touching = now;
  }

  /** Held by the arm: jerk loose, or lose what it costs. */
  private hold(dt: number, off: boolean): void {
    const { grip, mira, body, stage } = this, { feet } = stage.player;
    if (!grip) return;
    if (off || body.down || body.rising || this.waking || mira.helpless) { this.grip = null; return; }
    mira.walker.stand(dt, [feet.x, feet.z]);
    const end = grip.update(dt);
    if (!end) return;
    this.grip = null;
    if (end === 'lost') { this.grab(); return; }
    this.sounds.play('whoosh');
    mira.stagger({ x: Math.sin(this.me.root.rotation.y), z: Math.cos(this.me.root.rotation.y) }, 0.8, false);
    this.hunter.reel(3.4);
    this.breath = Math.max(this.breath, 0.7);
    stage.hud.say(text.jakt.loose, 3);
  }

  punch(): void {
    if (this.grip) { this.grip.jerk(); this.me.play('hit', false, 2.2); this.sounds.play('whoosh', undefined, 0.6); return; }
    if (this.body.down || this.body.rising || this.stage.rider.scooter || this.driving || this.me.busy) return;
    this.me.play('punch', false, 1.35);
    this.sounds.play('whoosh');
    window.setTimeout(() => this.land(), 190);
  }

  /** Where the fist is when the arm is out: whoever stands there gets it. */
  private land(): void {
    const { feet } = this.stage.player, yaw = this.me.root.rotation.y;
    const { mira, hunter } = this, other = this.crowd?.before(feet.x, feet.z, yaw);
    if (other) {
      this.sounds.play('punch');
      const police = this.crowd!.police.includes(other), way = { x: Math.sin(yaw), z: Math.cos(yaw) };
      if (other.fighter.struck(police ? 0 : 0.6)) other.strike({ x: way.x * 2.6, y: 1.4, z: way.z * 2.6, damage: 25, low: false }, 9);
      else other.stagger(way, police ? 0.9 : 0.5, true);
      this.crowd!.alarm(feet.x, feet.z, 16);
      // One fight is one crime, however many blows it takes.
      if (!this.beaten.has(other)) { this.beaten.add(other); this.crime(police ? 'police' : 'hit'); }
      return;
    }
    if (this.about && !mira.helpless && mira.distance(feet) < 1.9) {
      const ahead = ((mira.walker.x - feet.x) * Math.sin(yaw) + (mira.walker.z - feet.z) * Math.cos(yaw)) / Math.max(0.1, mira.distance(feet));
      if (ahead > 0.3) {
        this.sounds.play('punch');
        const way = { x: Math.sin(yaw), z: Math.cos(yaw) };
        if (mira.fighter.struck(0)) mira.strike({ x: way.x * 2.6, y: 1.4, z: way.z * 2.6, damage: 25, low: false }, 5);
        else { mira.stagger(way, 0.9, true); hunter.reel(3.2); }
        if (!this.struck) { this.struck = true; this.stage.hud.say(text.jakt.struck, 4); }
      }
    }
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
    me.root.visible = at.visible && !this.driving;
    me.root.position.set(at.x, at.y, at.z);
    me.root.rotation.y = at.yaw;
    me.riding = at.riding;
    me.sneaking = this.sneaking || body.rising;
    me.update(dt, at.speed);
    this.shade.set(at.x, at.y, at.z, 0.42, 0.42, 0, me.root.visible ? 0.6 : 0);
    body.walk(dt, Math.min(1, Math.hypot(at.x - this.was.x, at.z - this.was.z)));
    this.was.set(at.x, at.y, at.z);
  }

  /** A tram is about to run into the player, or has: whether the hunt deals with it. */
  tram({ tram, section }: { tram: DrawnTram; section: Footprint }): boolean {
    const v = tram.state.speed, fast = Math.abs(v);
    if (this.body.down || this.waking) return true;
    if (fast < DEADLY) return false;
    const { x, z } = this.stage.player.feet;
    if (inFootprint(section, x, z, 0.32)) this.strike(blowOf(section, v, x, z, false));
    return true;
  }

  /** Something the police hear of. */
  private crime(what: Parameters<Wanted['crime']>[0]): void {
    const first = this.wanted.stars === 0;
    if (!this.wanted.crime(what)) return;
    this.sounds.play('siren');
    if (this.crowd) this.crowd.last = [this.stage.player.feet.x, this.stage.player.feet.z];
    if (first) this.story.remark('stars');
  }

  get offer(): string | null {
    if (this.body.down || this.waking) return null;
    if (this.driving) return text.jakt.carOff;
    return this.near && !this.stage.rider.scooter ? text.jakt.car : null;
  }

  use(): boolean {
    if (this.driving) { this.getOut(); return true; }
    const car = this.near, { player } = this.stage;
    if (!car || this.stage.rider.scooter || this.body.down || this.waking) return false;
    // Whoever drove it is thrown out, and does not take it well.
    if (!car.parked) this.crime('theft');
    this.traffic.leave(car);
    this.car = car;
    this.driving = new Driving(car.yaw + Math.PI);
    player.wheels = this.driving;
    player.teleport(new Vector3(car.x, this.stage.rider.groundAt(car.x, car.z) + 0.05, car.z), car.yaw + Math.PI);
    this.was.copy(player.feet);
    this.back.copy(player.camera.position);
    this.sneaking = false;
    this.sounds.play('step');
    return true;
  }

  private getOut(): void {
    const { car, driving } = this, { player } = this.stage;
    if (!car || !driving) return;
    player.wheels = null;
    this.car = this.driving = null;
    car.speed = 0;
    // By the driver's door, or the other, or wherever there is room.
    const side = [1, -1].map((s): Pt => [car.x + Math.cos(car.yaw) * 1.55 * s, car.z - Math.sin(car.yaw) * 1.55 * s]).find(([x, z]) => this.ground.open(x, z));
    const c = side ? -1 : this.ground.nearest(car.x, car.z, 6), [x, z] = side ?? (c < 0 ? [car.x, car.z] : this.ground.at(c));
    this.put(x, z, player.yaw);
  }

  /** The cars, those who walk, and the police. */
  private street(dt: number, now: { aboard: boolean; under: boolean; daylight: number }): void {
    const { stage, traffic, crowd, body, wanted, out, story } = this, { player, trams, rider } = stage, { feet } = player;
    const away = now.under || now.aboard;
    Object.assign(out, { x: feet.x, z: feet.z });
    out.souls.length = out.trams.length = 0;
    if (!away && !this.driving) out.souls.push({ x: feet.x, z: feet.z, seen: this.sneaking ? 0 : stage.lights.levelAt(feet.x, feet.z) } satisfies Soul);
    if (this.about) out.souls.push({ x: this.mira.walker.x, z: this.mira.walker.z, seen: 0 });
    crowd?.souls(out.souls);
    for (const t of trams?.drawn ?? []) if (t.distance < 260) out.trams.push({ sections: t.sections, speed: t.state.speed });
    if (this.car && this.driving) this.wheel(this.car, this.driving);
    traffic.update(dt, out);
    this.near = null;
    for (const c of traffic.cars) {
      if (c === this.car) continue;
      const d = Math.hypot(c.x - feet.x, c.z - feet.z);
      if (d < 5 && !away && inFootprint(c.foot, feet.x, feet.z, 1.1) && Math.abs(c.speed) < 3) this.near = c;
      if (away || this.driving) continue;
      if (Math.abs(c.speed) > DEADLY && inFootprint(c.foot, feet.x, feet.z, 0.28) && !body.down) { this.strike(blowOf(c.foot, c.speed, feet.x, feet.z, true)); c.speed *= 0.45; c.notice = 9; }
      else if (d < 22 && c.notice > 0.5 && c.speed > 1 && Math.random() < dt * 0.9) this.sounds.play('horn', { x: c.x, y: feet.y + 1, z: c.z });
    }
    // Mira does not look round either.
    if (this.about && !this.mira.doll) for (const c of traffic.cars) if (Math.abs(c.speed) > DEADLY && inFootprint(c.foot, this.mira.walker.x, this.mira.walker.z, 0.25)) this.mira.strike(blowOf(c.foot, c.speed, this.mira.walker.x, this.mira.walker.z, true), 8);
    const done = over(story);
    if (crowd) {
      for (const a of crowd.update(dt, feet, traffic.cars, this.car, out.trams, now.under)) this.crime(crowd.police.includes(a) ? 'police' : 'ran over');
      const slow = !this.driving || Math.abs(this.driving.speed) < 2.5;
      const { seen, caught } = crowd.patrol(dt, done ? 0 : wanted.stars, feet, (a) => !away && this.sees(a), slow && !away && !body.down && !body.rising && !this.waking, now.under);
      wanted.update(dt, seen);
      if (caught && wanted.stars) this.arrest();
    }
    for (const c of traffic.cars) {
      // The ground under each is felt for only now and then: the streets are flat.
      const was = this.heights.get(c);
      if (was === undefined || Math.random() < dt * 5) this.heights.set(c, Math.hypot(c.x - feet.x, c.z - feet.z) < 90 ? rider.groundAt(c.x, c.z) : STREET_Y);
    }
    if (this.heights.size > 60) this.heights.clear();
    this.models.update(now.under ? [] : traffic.cars, this.marked, (c) => (c === this.car ? feet.y : this.heights.get(c) ?? STREET_Y), 1 - now.daylight);
    this.panel.setStars(wanted.stars, wanted.cooling);
  }

  private sees(a: Actor): boolean {
    const { feet } = this.stage.player, w = a.walker, d = a.distance(feet), ahead = ((feet.x - w.x) * Math.sin(w.yaw) + (feet.z - w.z) * Math.cos(w.yaw)) / Math.max(0.1, d);
    if (d > 4 && (ahead < 0 || d > (this.sneaking ? 14 : 24) + 34 * this.stage.lights.levelAt(feet.x, feet.z))) return false;
    return this.sight(EYE.set(w.x, a.y + 1.6, w.z), CHEST.set(feet.x, feet.y + (this.sneaking ? 0.75 : 1.35), feet.z)) > 0.98;
  }

  /** Taken: a little further back, with nothing left to answer for. */
  private arrest(): void {
    const { hud } = this.stage;
    this.wanted.clear();
    this.stage.rider.stepOff();
    this.getOut();
    void this.dark(() => {
      const { at, yaw } = this.checkpoint;
      this.put(at[0], at[1], yaw);
      this.crowd?.clear();
      if (this.about) { this.behind(55, 95); this.hunter.reel(6); }
      hud.say(text.jakt.arrested, 7);
    });
  }

  /** The player's car: where the player is, as far as the walls and the others let it. */
  private wheel(car: Car, d: Driving): void {
    const { feet } = this.stage.player, way = Math.sign(d.speed) || 1;
    car.x = feet.x;
    car.z = feet.z;
    car.yaw = d.heading + Math.PI;
    car.speed = d.speed;
    car.stamp();
    const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw), nx = car.x + sin * CAR.hl * way, nz = car.z + cos * CAR.hl * way;
    if ([-0.7, 0, 0.7].some((s) => this.ground.kind(nx + cos * s, nz - sin * s) === SHUT)) d.met(0);
    for (const o of this.traffic.cars) if (o !== car && [-0.8, 0, 0.8].some((s) => inFootprint(o.foot, nx + cos * s, nz - sin * s, 0.05))) {
      d.crash = Math.max(d.crash, Math.abs(d.speed - o.speed));
      d.speed = -way * Math.min(1.2, Math.abs(d.speed) * 0.2);
      o.speed = 0;
      break;
    }
    if (d.crash > 3) { this.sounds.play('crash', undefined, Math.min(1, d.crash / 9)); if (d.crash > 7) { this.sounds.play('glass'); this.body.health = Math.max(20, this.body.health - (d.crash - 6) * 4); } }
    d.crash = 0;
  }

  /** Behind the car, as far as the walls let it. */
  private follow(dt: number, d: Driving): void {
    const { player, physics } = this.stage, { camera, feet } = player;
    const pitch = Math.max(-0.7, Math.min(0.35, player.pitch - 0.12)), back = 6.1 + Math.abs(d.speed) * 0.09;
    const from = { x: feet.x, y: feet.y + 1.75, z: feet.z }, dir = { x: Math.sin(player.yaw) * Math.cos(pitch), y: -Math.sin(pitch) + 0.02, z: Math.cos(player.yaw) * Math.cos(pitch) };
    const hit = physics.world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, dir, new physics.R.Ball(0.25), 0, back, true, undefined, undefined, player.collider);
    const room = hit ? Math.max(0.6, hit.time_of_impact) : back;
    this.back.lerp(CHEST.set(from.x + dir.x * room, Math.max(feet.y + 0.5, from.y + dir.y * room), from.z + dir.z * room), 1 - Math.exp(-dt * 14));
    camera.position.copy(this.back);
    camera.rotation.set(pitch, player.yaw, 0);
  }

  update(dt: number, now: { aboard: boolean; under: boolean; daylight: number; clock: string }): void {
    const { player } = this.stage, { body, story } = this;
    this.tempo = body.tempo;
    this.clock = now.clock;
    const running = player.stepped > 0 && player.running && !this.sneaking;
    this.breath = Math.max(0, Math.min(1, this.breath + (running ? -dt / BREATH.out : dt / BREATH.back)));
    if (this.breath === 0) this.winded = true;
    else if (this.breath > 0.35) this.winded = false;
    player.pace = this.grip ? 0 : (this.bumped > 0 || this.guarding ? 0.45 : 1) * (this.sneaking || body.rising ? SNEAK : PACE * (body.health < 40 ? 0.88 : 1) * (this.winded && running ? BREATH.winded : 1));
    if (body.down && body.still && !this.waking) {
      if (body.dead) this.killed();
      else this.stand();
    }
    if (!this.panel.asking) {
      this.street(dt, now);
      this.chase(dt, now);
      this.bodies(dt, now.under || now.aboard);
      const { feet } = player;
      for (const beat of story.update(dt, { player: [feet.x, feet.z], mood: this.about ? this.hunter.mood : null, up: !body.down && !this.waking && !now.under })) this.happen(beat);
    }
    this.show();
    this.marks.update(dt, uniforms.uWet.value);
    if (this.driving) this.follow(dt, this.driving);
    this.debugCam?.();
  }
  private clock = '';
  private winded = false;

  /** The one in the raincoat: what they sense, what they do, and what comes of it. */
  private chase(dt: number, now: { aboard: boolean; under: boolean }): void {
    const { mira, hunter, body, stage } = this, { player, trams } = stage, { feet } = player, w = mira.walker;
    if (!this.about) { mira.person.root.visible = false; return; }
    const far = mira.distance(feet), out = now.aboard || now.under;
    // Left far behind (a tram, a car, a night on a bench): there again, a street away and out of sight.
    if (far > 150 && !mira.doll) this.behind(55, 95);
    this.hold(dt, out);
    if (mira.doll) hunter.reel(2.5);
    else if (this.grip) this.seen = true;
    else if (mira.reels > 0) w.stand(dt, [feet.x, feet.z]);
    else if (!mira.helpless) {
      this.look -= dt;
      if (this.look <= 0) {
        this.look = 0.16;
        const eye = EYE.set(w.x, mira.y + 1.6, w.z);
        this.sight1 = far < 90 && this.sight(eye, CHEST.set(feet.x, feet.y + (this.sneaking ? 0.75 : 1.35), feet.z)) > 0.985;
      }
      const speed = this.driving ? Math.abs(this.driving.speed) : stage.rider.scooter ? stage.rider.scooter.speed : dt > 0 ? player.stepped / dt : 0;
      const senses = {
        x: w.x, z: w.z, yaw: w.yaw, player: [feet.x, feet.z] as Pt, sight: this.sight1 && !out, light: stage.lights.levelAt(feet.x, feet.z),
        sneaking: this.sneaking, noise: out ? 0 : noiseOf(speed, this.sneaking, !!stage.rider.scooter || !!this.driving), trail: this.scent(w.x, w.z),
      };
      const was = hunter.mood;
      const plan = body.down || this.waking || over(this.story) ? null : hunter.think(dt, senses);
      if (hunter.mood === 'chase' && was !== 'chase') this.sounds.play('sting');
      if (plan) w.go(dt, plan.to, plan.speed * (mira.person.blood.value > 0.55 ? 0.9 : 1), hunter.mood === 'chase' ? 0.7 : 0.6);
      else w.stand(dt, [feet.x, feet.z]);
      this.seen = hunter.mood === 'chase' ? this.sight1 : hunter.mood === 'search' && hunter.sees(senses);
      if (hunter.mood === 'chase') {
        this.shout -= dt;
        if (this.shout <= 0 && far < 40) { this.shout = 9 + Math.random() * 6; stage.hud.say(`”${text.jakt.shout[Math.floor(Math.random() * text.jakt.shout.length)]}”`, 3); }
        if (far < REACH && !(this.driving && Math.abs(this.driving.speed) > 2) && !body.down && !body.rising && !out && !this.waking) this.seize();
      }
    }
    // The trams do not stop for anyone.
    if (!mira.doll) {
      const hit = trams?.inTheWay(w.x, w.z);
      if (hit && Math.abs(hit.tram.state.speed) > DEADLY && inFootprint(hit.section, w.x, w.z, 0.3)) mira.strike(blowOf(hit.section, hit.tram.state.speed, w.x, w.z, false), 9);
    }
    mira.update(dt, far < 260 && !now.under);
  }
  private seen = false;

  /** The freshest blood of the player's near a place that leads on toward them. */
  private scent(x: number, z: number): Pt | null {
    const { trail } = this.body;
    for (let i = trail.length - 1; i >= 0; i--) {
      const d = Math.hypot(trail[i][0] - x, trail[i][1] - z);
      if (d < 1.6) return null;
      if (d < 13) return trail[i];
    }
    return null;
  }

  /** Puts the hunter somewhere out of sight, behind the player if there is room there. */
  private behind(near: number, far: number): void {
    const { player } = this.stage, { feet, yaw } = player;
    let best: Pt | null = null, most = -Infinity;
    for (let i = 0; i < 14; i++) {
      const at = this.ground.somewhere(feet.x, feet.z, near, far, Math.random);
      if (!at) continue;
      const d = Math.hypot(at[0] - feet.x, at[1] - feet.z);
      const back = ((at[0] - feet.x) * Math.sin(yaw) + (at[1] - feet.z) * Math.cos(yaw)) / d;
      const hidden = this.sight(EYE.set(at[0], feet.y + 1.6, at[1]), player.camera.position) < 0.98 ? 1 : 0;
      if (back + hidden * 1.5 > most) { most = back + hidden * 1.5; best = at; }
    }
    if (best) this.mira.place(...best);
  }

  /** A hand round the arm: a few seconds to jerk loose. */
  private seize(): void {
    const { player, rider, hud } = this.stage;
    rider.stepOff();
    this.getOut();
    this.grip = new Grip();
    player.resetInput();
    this.sounds.play('gasp');
    this.me.play('hit', false, 1.5);
    hud.say(this.stage.touchMode ? text.jakt.heldTouch : text.jakt.held, 3);
  }

  /** Got hold of: torn loose, and it costs. The third time there is a bench. */
  private grab(): void {
    const { hud, player } = this.stage, { body, marks, mira } = this, { feet } = player;
    this.caught++;
    this.sounds.play('gasp');
    this.sounds.play('punch', undefined, 0.7);
    this.stage.rider.stepOff();
    this.getOut();
    if (this.caught % 3 === 0) {
      void this.dark(() => {
        const { at, yaw } = this.checkpoint;
        this.put(at[0], at[1], yaw);
        body.health = 90;
        this.me.blood.value = 0;
        body.trail.length = 0;
        this.behind(55, 95);
        this.hunter.reel(8);
        hud.say(text.jakt.bench, 9);
      });
      return;
    }
    body.health = Math.max(12, body.health - 24);
    this.me.play('hit');
    if (marks.bloody) this.me.blood.value = Math.min(0.7, this.me.blood.value + 0.12);
    marks.spray(feet.x, feet.y + 1.2, feet.z, { x: Math.sin(mira.walker.yaw), z: Math.cos(mira.walker.yaw) }, 34, 2.2);
    marks.lay('splash', feet.x, feet.y + 0.3, feet.z, 0.3);
    this.hunter.reel(4.5);
    this.breath = Math.max(this.breath, 0.7);
    hud.say(text.jakt.grab, 5);
  }

  /** What the story says happens. */
  private happen(beat: Beat): void {
    const { player } = this.stage;
    switch (beat.do) {
      case 'message': this.message(beat.id); break;
      case 'picked': this.me.play('pick', false, 1.3); this.box.visible = false; break;
      case 'appear': this.about = true; this.behind(34, 60); break;
      case 'chase':
        this.hunter.let = true;
        if (this.mira.distance(player.feet) > 45) this.behind(24, 40);
        this.hunter.chase([player.feet.x, player.feet.z]);
        this.sounds.play('sting');
        this.shout = 3;
        break;
      case 'checkpoint': this.checkpoint = { at: [player.feet.x, player.feet.z], yaw: player.yaw }; break;
      case 'label': void this.end(); break;
      case 'lose': void this.lost(); break;
    }
  }

  private message(id: Message): void {
    const mira = id === 'miraHint';
    this.sounds.play('phone');
    this.panel.message(mira ? text.jakt.mira : text.jakt.vaxeln, text.jakt.msg[id], this.clock, 8, mira);
  }

  /** The picture dark for a moment, while things are put elsewhere. */
  private async dark(during: () => void): Promise<void> {
    const { hud, player, world } = this.stage;
    this.waking = true;
    player.enabled = false;
    player.resetInput();
    try {
      await hud.blackout(() => { during(); world.ensureBuilt(player.feet.x, player.feet.z, 150); });
    } finally {
      this.waking = false;
      player.enabled = true;
    }
  }

  /** A question over the game: the mouse let go, and taken again afterwards. */
  private async ask(title: string, body: string, options: string[]): Promise<number> {
    const { player, hud, debug } = this.stage;
    player.enabled = false;
    player.resetInput();
    const chosen = this.panel.choose(title, body, options);
    if (document.pointerLockElement) document.exitPointerLock();
    const n = await chosen;
    player.enabled = true;
    if (!debug) hud.resumeButton.click();
    return n;
  }

  /** At Domkyrkan's door, with the label read and someone standing where the light ends. */
  private async end(): Promise<void> {
    const { player } = this.stage, { feet } = player, t = text.jakt;
    this.hunter.let = false;
    this.hunter.mood = 'stalk';
    this.message('door');
    const at = this.ground.somewhere(feet.x, feet.z, 7, 10, Math.random);
    if (at) this.mira.place(...at);
    this.mira.walker.yaw = Math.atan2(feet.x - this.mira.walker.x, feet.z - this.mira.walker.z);
    player.enabled = false;
    await new Promise((r) => setTimeout(r, this.stage.debug ? 300 : 3800));
    const n = await this.ask(t.labelTitle, t.labelText, [t.leave, t.openIt, t.throw]);
    this.ending = n;
    this.story.end();
    this.about = n === 2;
    if ((await this.ask(t.ends[n].title, t.ends[n].text, [t.again, t.walkOn])) === 0) this.restart();
  }
  /** How it ended: 0 left at the door, 1 opened, 2 in the canal; null while it goes on. */
  ending: number | null = null;

  /** Killed too often: someone else is sent, unless one tries again. */
  private async lost(): Promise<void> {
    const t = text.jakt;
    if ((await this.ask(t.loseTitle, t.loseText, [t.retry, t.again])) === 0) this.story.retry();
    else this.restart();
  }

  /** From the start, on the station's square. */
  restart(): void {
    this.story = new Story();
    this.about = false;
    this.ending = null;
    this.caught = 0;
    this.hunter = new Hunter(Math.random, (from, near, far) => this.ground.somewhere(from[0], from[1], near, far, Math.random));
    this.marks.clear();
    this.getOut();
    this.wanted.clear();
    this.crowd?.clear();
    this.box.visible = true;
    this.body.health = 100;
    this.body.trail.length = 0;
    this.me.blood.value = 0;
    this.checkpoint = this.first;
    void this.dark(() => this.put(this.first.at[0], this.first.at[1], this.first.yaw));
  }
  private readonly first: { at: Pt; yaw: number };

  /** What the player is told by the picture's edge, the heart and the line under the clock. */
  private show(): void {
    const { hunter, mira, body, story, panel } = this, { feet } = this.stage.player;
    const hunted = this.about && !over(story) && (hunter.mood === 'chase' || hunter.mood === 'search');
    const far = this.about ? mira.distance(feet) : Infinity;
    const fear = hunted ? Math.max(0, 1 - far / 55) * (hunter.mood === 'chase' ? 1 : 0.7) : this.about && !over(story) ? Math.max(0, 1 - far / 30) * 0.35 : 0;
    this.sounds.fear += (fear - this.sounds.fear) * 0.05;
    panel.feel(Math.min(1, Math.max(0, (75 - body.health) / 75)), this.sounds.fear * 0.55);
    panel.setEye(hunted && !body.down ? (this.seen ? 'seen' : 'hidden') : null);
    panel.setTurbo(this.stage.rider.scooter ? this.turbo.charge : null, this.turbo.on);
    const { target } = story, t = text.jakt;
    const m = target ? String(Math.round(Math.hypot(target[0] - feet.x, target[1] - feet.z) / 5) * 5) : '';
    panel.setGoal(hunted ? t.goalHide : story.chapter === 'fetch' ? t.goalFetch.replace('{m}', m) : target ? (Number(m) < 90 ? t.goalLabel : t.goalGo).replace('{m}', m) : story.chapter === 'done' ? t.goalFree : '');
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

  /** Killed: the dark, and then the last safe place, unless it was once too often. */
  private killed(): void {
    const { hud } = this.stage;
    void this.dark(() => {
      const { at, yaw } = this.checkpoint;
      this.body.rise(0.01, () => this.put(at[0], at[1], yaw));
      this.body.health = 62;
      if (this.about) { this.behind(45, 80); this.hunter.reel(9); }
      hud.say(this.story.deaths === 0 ? text.jakt.wake : text.jakt.wakeFar, 6);
      this.story.died().forEach((b) => this.happen(b));
    });
  }

  hear(out: AudioOut | null, dt: number): void {
    this.sounds.spent = Math.max(0, Math.min(1, Math.max((70 - this.body.health) / 70, 1 - this.breath * 1.3)));
    this.sounds.update(out, dt);
  }
}
