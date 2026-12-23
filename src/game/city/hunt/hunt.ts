// "Sista leveransen": the hunt through the rainy city, behind `?jakt`. Everything it needs is loaded with it, so the
// game without it is as it was. This holds its parts together: the player's own figure and body, what lies on the
// ground, and (as they come) the hunter, the story and the traffic.

import { Group, Matrix4, MeshBasicMaterial, Vector3, type Mesh, type Scene } from 'three';
import type { Hud } from '../../hud';
import { text } from '../../i18n/text';
import type { Physics } from '../../physics';
import type { Player } from '../../player';
import { keyName, settings } from '../../settings';
import type { AudioOut } from '../../sfx';
import { inFootprint, type Footprint } from '../aside';
import { uniforms, type LightMap } from '../evening/light';
import type { Rider, Stand } from '../evening/rider';
import { Turbo } from '../evening/scooter';
import { STREET_Y, type Pt } from '../geo';
import { inRooms } from '../grandCentral';
import type { DrawnTram, Trams } from '../trams';
import type { CityWorld } from '../world';
import { PICKUP } from '../evening/delivery';
import { Actor, type Around } from './actor';
import { Arms } from './arms';
import { Aid, HALL } from './aid';
import { Body, type Blow, type Cause } from './body';
import { CarModels } from './cars';
import { blowOf, Crowd } from './crowd';
import { Board, BOARD } from './board';
import type { Dead } from './dead';
import { Many } from './effects';
import { Habits } from './habits';
import { Horde } from './horde';
import { NOTICES } from './fiction';
import { LOUD } from './gun';
import { CAR_AT, Night, STATION, type NightBeat } from './night';
import type { V3 } from './impact';
import type { Solid } from './ragdoll';
import { apart, BLOW, BUMP, Fighter, GRIT, Grip, TACKLE, type Bodied } from './fight';
import { Hunter, noiseOf } from './hunter';
import { reach } from './limb';
import { Marks, type Follower } from './marks';
import { Ground, OPEN, SHUT, type WalkFile } from './nav';
import { Panel } from './panel';
import { dressed, people, type Person } from './person';
import { mixOf, type Kind } from './kinds';
import { better, Score, type Grade, type Leg } from './score';
import { HuntSounds } from './sounds';
import { THIRD, WORTH, type Blow as Stroke } from './swing';
import { DOOR, Story, type Beat, type Message } from './story';
import { bag, kit, parcel, uniform } from './things';
import { Car, CAR, Driving, Streets, Traffic, type Soul, type World } from './traffic';
import { Wanted } from './wanted';
import { TRACKS } from './wear';
import { Tasks, TASKS } from './tasks';
import walkUrl from './walk.json?url';
import waterUrl from './water.json?url';

export interface Stage {
  root: HTMLElement; scene: Scene; physics: Physics; player: Player; hud: Hud; rider: Rider;
  /** The openings in the station hall's floor; none before it opens. */
  wells: Array<{ x0: number; x1: number; z0: number; z1: number }>;
  lights: LightMap; world: CityWorld; trams: Trams | null; touchMode: boolean; debug: boolean;
}

/** Walking and running in the hunt, against the game's own quick pace; and sneaking. */
const PACE = 0.78, SNEAK = 0.34;
/** Running flat out lasts this many seconds, and comes back over so many; winded one runs this much slower. */
const BREATH = { out: 13, back: 9, winded: 0.76 };
/** An arm's length: caught, or struck. */
const REACH = 1.25;
/** The arms put up within so many seconds of the hands closing turn them off for good; and how long the opening after it lasts. */
const PARRY = { early: 0.38, open: 1.5 };
/** Seconds Mira fights harder after a good blow or a parry. */
const CHEER = 5;
/** A tram slower than this only makes one step aside, as in the city without the hunt. */
const DEADLY = 2.2;

const SAVED = 'over-goteborg:jakt-etapp', BEST = 'over-goteborg:jakt-rekord', BURSTS = 'over-goteborg:jakt-turbo', GRADES = 'over-goteborg:jakt-betyg';
/** So many phones fit in the pockets; thrown so fast, along and up. */
const POCKETS = 3, THROW = { fast: 12.5, up: 3.4 };
/** The burst has been used so often: how need not be said again. */
const LEARNT = 2;
const SPOT = new Matrix4();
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
  /** Seconds the arms have been up, and down. */
  private upFor = 0;
  private downFor = 9;
  /** Seconds left in which the next blow lands hard and at once. */
  private counter = 0;
  private cheer = 0;
  readonly habits = new Habits();
  private taught = new Set<string>();
  /** How well each stretch goes, and the small things there are to do afterwards. */
  readonly score = new Score();
  readonly tasks = new Tasks();
  private whole = 100;
  /** Phones taken from those who no longer need them. */
  phones = 0;
  /** Which way the player goes against where they look: ahead and to the right, m/s. */
  private readonly going = { f: 0, s: 0 };
  /** Seconds one is slowed after running into someone. */
  private bumped = 0;
  /** The crowbar and the pistol, and those they are for. */
  arms!: Arms;
  horde: Horde | null = null;
  /** `&labb`: one of them and one passer-by on the square, to try things on. */
  readonly lab = new URLSearchParams(location.search).has('labb');
  /** The hands that have hold of the player. */
  private readonly hands = new Set<Dead>();
  private readonly holds = new Grip();
  private bite = 0;
  private both = 0;
  /** Real seconds the picture still stands, for the weight of a blow. */
  private stop = 0;
  /** The way the body is turned while it fights; null when it goes where it walks. */
  private square: number | null = null;
  private squared = 0;
  private aimKey = false;
  private readonly rear = new Vector3();
  private back2 = 0;
  /** All that comes after the label; null before it. */
  night: Night | null = null;
  board: Board | null = null;
  /** In the station's hall, and it is night. */
  inside = false;
  /** Whether Mira fights beside one. */
  ally = false;
  private hall: Ground | null = null;
  private patrolCar: Car | null = null;
  private blowIn = 0;
  private shocked = 0;
  private record = 0;
  /** The people are gone from the streets and the station. */
  get alone(): boolean { return this.night !== null; }
  /** What the stops' displays say between the trams. */
  get notice(): string | null {
    if (!this.night) return this.story.chapter === 'hunted' ? NOTICES.missing : null;
    const { act } = this.night;
    return act === 'station' || act === 'wave' || act === 'strike' ? NOTICES.waiting : act === 'call' || act === 'first' || act === 'brunn' ? NOTICES.called : null;
  }
  /** Nobody leaves the hall while it goes on. */
  get sealed(): boolean { return !!this.night && ['wave', 'strike', 'quiet', 'answer'].includes(this.night.act); }
  /** What one walks on here. */
  private get floor(): Ground { return this.inside && this.hall ? this.hall : this.ground; }
  /** Whom one has already answered for having hit. */
  private readonly beaten = new WeakSet<Actor>();
  /** Who touched last frame, so that a push counts once. */
  private touching = new Set<Actor>();
  private readonly turbo = new Turbo();
  /** Dressings in the streets, and those in the hall. */
  aid = new Aid();
  private below = new Aid(HALL);
  private readonly kits: Many;
  private bursts = 0;
  private bursting = false;
  private readonly box: Mesh = parcel();
  private readonly was = new Vector3();
  private readonly shade: Follower;

  constructor(readonly stage: Stage) {
    this.group.name = 'hunt';
    stage.scene.add(this.group);
    this.marks = new Marks(this.group, stage.touchMode ? 160 : 320, stage.touchMode ? 60 : 160, (x, _y, z) => stage.rider.groundAt(x, z));
    this.shade = this.marks.follow('shade');
    this.panel = new Panel(stage.root);
    this.kits = new Many(this.group, kit(), dressed(new MeshBasicMaterial({ vertexColors: true })), 24);
    try { this.bursts = Number(localStorage.getItem(BURSTS)) || 0; } catch { /* Said again. */ }
    const { feet, yaw } = stage.player;
    this.checkpoint = this.first = { at: [feet.x, feet.z], yaw };
  }

  get target(): Pt | null { const to = this.night ? this.night.target : this.story.target; return to === CAR_AT && this.patrolCar ? [this.patrolCar.x, this.patrolCar.z] : to; }

  /** The camera is this one's while the player lies there, or when pictures are taken. */
  get camera(): boolean { return this.body.down !== null || this.debugCam !== null || this.driving !== null || this.back2 > 0.02; }

  async ready(): Promise<this> {
    const { stage } = this;
    const [[me, mira], file, water] = await Promise.all([people(['du', 'mira']), fetch(walkUrl).then((r) => r.json() as Promise<WalkFile>), fetch(waterUrl).then((r) => r.json() as Promise<{ runs: string }>)]);
    this.ground = new Ground(file);
    this.ground.flood(water.runs);
    this.me = me();
    this.group.add(this.me.root);
    this.body = new Body(this.me, this.marks, this.sounds, {
      ground: (x, z) => stage.rider.groundAt(x, z),
      open: (x, z) => this.floor.open(x, z),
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
      this.crowd.over = (car, at) => this.rolled(car, at);
    });
    void people(stage.touchMode ? ['man1', 'kvinna1', 'man2'] : ['man1', 'kvinna1', 'man2', 'kvinna2']).then((makers) => {
      const around: Around = { height: (x, z) => (this.inside ? this.deep(x, z) : stage.rider.groundAt(x, z)), boxes: () => this.boxes() };
      this.horde = new Horde({ ran: (car, speed) => { this.sounds.play('hit', undefined, Math.min(1, Math.abs(speed) / 9)); car.wear.ran(speed); if (car === this.car && this.driving) { this.driving.speed *= 0.88; stage.player.lurch(0.35); } }, over: (car, at) => this.rolled(car, at), cried: () => this.stage.player.lurch(0.18), died: (d, how) => { if (this.tasks.died(how)) this.rewarded(); const at = d.doll?.middleOfHips ?? d.person.root.position; if (how !== 'canal') (this.inside ? this.below : this.aid).killed(at.x, at.z, this.body.health); }, group: this.group, ground: this.ground, marks: this.marks, sounds: this.sounds, around, visible: (x, z) => this.visible(x, z), light: (x, z) => (this.inside ? 1 : stage.lights.levelAt(x, z)), sees: (a) => this.sight(EYE.set(a.walker.x, a.y + (a.crawling ? 0.5 : 1.55), a.walker.z), CHEST.set(stage.player.feet.x, stage.player.feet.y + (this.sneaking ? 0.75 : 1.35), stage.player.feet.z)) > 0.98 }, makers, stage.touchMode ? 6 : 14);
      if (this.lab) this.practise();
    });
    this.arms = new Arms(this.group, { me: this.me, wall: (from, way, far) => this.wall(from, way, far) });
    this.mira.fighter = new Fighter(GRIT.mira);
    this.me.pose = () => { this.guardPose(); if (!body0.down) this.arms.pose(); };
    const body0 = this.body;
    // Hurt before it all began.
    this.mira.wounded = true;
    this.mira.person.blood.value = this.marks.bloody ? 0.26 : 0;
    stage.rider.stand = this;
    stage.rider.turbo = this.turbo;
    window.addEventListener('keydown', (e) => {
      if (e.repeat || !stage.player.enabled || (e.target instanceof HTMLElement && e.target.closest('button, input, select, textarea, a'))) return;
      if (e.code === 'KeyC') this.sneaking = !this.sneaking;
      if (e.code === 'KeyF') this.guardKey = true;
      if (e.code === 'KeyR') this.reload();
      if (e.code === 'KeyT') this.toss();
      if (settings.action(e.code) === 'punch') this.attack();
    });
    window.addEventListener('keyup', (e) => { if (e.code === 'KeyF') this.guardKey = false; if (settings.action(e.code) === 'punch') this.arms.release(); });
    window.addEventListener('blur', () => { this.guardKey = this.aimKey = false; this.arms.release(); });
    document.addEventListener('mousedown', (e) => {
      if (!stage.player.enabled || !document.pointerLockElement) return;
      if (e.button === 2) this.aimKey = true;
      if (e.button === 0) { if (this.arms.aiming) this.shoot(); else this.attack(); }
    });
    document.addEventListener('mouseup', (e) => { if (e.button === 2) this.aimKey = false; if (e.button === 0) this.arms.release(); });
    document.addEventListener('contextmenu', (e) => { if (document.pointerLockElement) e.preventDefault(); });
    if (stage.touchMode) this.panel.thrower = this.panel.buttons([{ label: text.jakt.sneak, press: () => (this.sneaking = !this.sneaking) }, { label: text.jakt.punch, press: () => { if (this.arms.aiming) this.shoot(); else this.attack(); }, release: () => this.arms.release() }, { label: text.jakt.aim, press: () => (this.aimKey = !this.aimKey) }, { label: text.jakt.guard, press: () => { this.guardFor = 1.3; } }, { label: text.jakt.toss, press: () => this.toss() }]).at(-1)!;
    let saved: number | null = null;
    try { const s = localStorage.getItem(SAVED); saved = s === null ? null : Number(s[0]); this.ally = s?.[1] === 'm'; this.record = Number(localStorage.getItem(BEST)) || 0; } catch { /* From the start. */ }
    const place = saved === null ? null : text.jakt.places[saved] ?? null;
    if (!stage.debug) this.panel.warn(place, (blood, on) => { this.marks.bloody = blood; stage.hud.resumeButton.click(); if (on && saved !== null) this.resume(saved, this.ally); else this.ally = false; });
    this.marks.bloody = this.panel.blood || stage.debug;
    return this;
  }

  /** A phone out of the pocket, and away: they go where it rings. */
  toss(): void {
    const { player } = this.stage, { feet, pitch, yaw } = player;
    if (!this.phones || !this.horde || this.body.down || this.body.rising || this.waking || this.driving || this.hands.size) return;
    this.phones--;
    const up = Math.max(-0.2, Math.min(0.9, pitch)), k = Math.cos(up) * THROW.fast, x = -Math.sin(yaw), z = -Math.cos(yaw);
    this.me.play('punch', false, 1.5);
    this.square = yaw + Math.PI;
    this.squared = 0.5;
    this.sounds.play('whoosh');
    this.horde.toss(EYE.set(feet.x + x * 0.4, feet.y + 1.7, feet.z + z * 0.4), CHEST.set(x * k, THROW.up + Math.sin(up) * THROW.fast, z * k));
  }

  /** What is told the first time: how to use the phones, and what each kind of them is. */
  private tell(what: 'phones' | Kind, line: string): void { const key = `told-${what}`; if (this.taught.has(key)) return; this.taught.add(key); this.stage.hud.say(line, 6); }

  /** The phones on the ground, the kinds one has not met, and the small things to do. */
  private round(dt: number): void {
    const { horde, stage, score, tasks, night, body } = this, { feet } = stage.player, t = text.jakt;
    if (!horde) return;
    const lost = this.whole - body.health;
    if (lost > 0.01) { score.hurt(lost); tasks.hurt(); }
    this.whole = body.health;
    score.update(dt);
    const free = !body.down && !this.waking && !this.driving;
    for (const d of horde.all) {
      if (d.loot && free && this.phones < POCKETS && d.doll && Math.hypot(d.doll.middleOfHips.x - feet.x, d.doll.middleOfHips.z - feet.z) < 1.05) {
        d.loot = false;
        this.phones++;
        this.sounds.play('send');
        this.tell('phones', stage.touchMode ? t.phonesTouch : t.phones);
      }
      if (d.kind !== 'plain' && d.able && free && !this.taught.has(`told-${d.kind}`) && d.distance(feet) < 20 && this.visible(d.walker.x, d.walker.z)) this.tell(d.kind, t.kinds[d.kind]);
    }
    this.panel.setLures(this.phones ? (stage.touchMode ? t.pocketTouch : t.pocket).replace('{n}', String(this.phones)) : '');
    const plays = night?.act === 'free' || night?.act === 'rest';
    if (plays) tasks.offer(this.inside, this.arms.gun.owned && this.arms.gun.loaded + this.arms.gun.spare > 0);
    this.panel.setTask(plays && tasks.now ? `${t.task}: ${t.tasks[tasks.now].replace('{n}', String(TASKS[tasks.now].n))} · ${tasks.count}/${TASKS[tasks.now].n}` : '');
  }

  /** One of the small things is done: shots, and something for the wounds. */
  private rewarded(): void {
    if (this.arms.gun.owned) this.arms.gun.give(6);
    this.body.health = Math.min(100, this.body.health + 25);
    this.whole = this.body.health;
    this.sounds.play('dressing');
    this.stage.hud.say(text.jakt.taskDone, 5);
  }

  /** From one stretch of the night to the next: what the last was worth. */
  private stretch(night: Night): void {
    const { act } = night, leg: Leg | null = act === 'brunn' || act === 'station' ? act : act === 'wave' ? (`wave${night.wave}` as Leg) : null;
    const r = act === 'call' || act === 'first' ? null : this.score.to(leg);
    if (!r) return;
    const t = text.jakt, s = Math.round(r.seconds);
    let best: Partial<Record<Leg, Grade>> = {};
    try { best = JSON.parse(localStorage.getItem(GRADES) ?? '{}') as typeof best; } catch { /* None kept. */ }
    const was = best[r.leg];
    if (better(r.grade, was)) try { localStorage.setItem(GRADES, JSON.stringify({ ...best, [r.leg]: r.grade })); } catch { /* This time only. */ }
    this.panel.grade(r.grade, [`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, t.gradeHarm.replace('{n}', String(Math.round(r.harm))), r.aim === null ? '' : t.gradeAim.replace('{n}', String(Math.round(r.aim * 100))), was ? t.gradeBest.replace('{b}', better(was, r.grade) ? was : r.grade) : ''].filter(Boolean).join(' · '));
  }

  /** What drives near the player, as boxes. */
  private boxes(): Solid[] {
    const out: Solid[] = [];
    if (this.inside) return this.board ? [{ x: BOARD.x, z: BOARD.z, dx: 1, dz: 0, hl: BOARD.deep / 2, hw: BOARD.wide / 2 }] : out;
    for (const t of this.stage.trams?.drawn ?? []) { if (t.distance > 40) break; out.push(...t.sections); }
    const { feet } = this.stage.player;
    for (const c of this.traffic?.cars ?? []) if (Math.hypot(c.x - feet.x, c.z - feet.z) < 60) out.push({ ...c.foot, car: true, speed: c.speed });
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

  /** The first wall from a point along `way`, and how it faces. */
  private wall(from: Vector3, way: Vector3, far: number): { d: number; normal: Vector3 } | null {
    const { physics, player } = this.stage;
    const hit = physics.world.castRayAndGetNormal(new physics.R.Ray(from, way), far, true, undefined, undefined, player.collider);
    return hit ? { d: hit.timeOfImpact, normal: new Vector3(hit.normal.x, hit.normal.y, hit.normal.z) } : null;
  }

  /** Whether the player would see someone at a place. */
  private visible(x: number, z: number): boolean {
    const { camera } = this.stage.player, dx = x - camera.position.x, dz = z - camera.position.z, d = Math.hypot(dx, dz);
    camera.getWorldDirection(CHEST);
    if (d > 4 && (dx * CHEST.x + dz * CHEST.z) / d < 0.45) return false;
    return d < 170 && this.sight(EYE.copy(camera.position), CHEST.set(x, STREET_Y + 1.5, z)) > 0.98;
  }

  /** The player is struck: thrown to the ground, or worse. */
  strike(blow: Blow, why?: Cause): void {
    const { rider, player } = this.stage;
    if (this.body.down || this.waking) return;
    rider.stepOff();
    this.getOut();
    this.sneaking = false;
    this.me.riding = false;
    player.enabled = false;
    player.resetInput();
    this.arms.stop();
    this.aimKey = false;
    for (const d of this.hands) d.holding = false;
    this.hands.clear();
    this.body.strike(blow, player.camera, why);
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
    body.hurt(held ? BLOW.guarded : BLOW.damage, 'fist');
    if (held && !body.dead) return;
    stage.rider.stepOff();
    if (body.health < 20) { by.fighter.calm(); this.strike({ x: way.x * 2.4, y: 1.3, z: way.z * 2.4, damage: 0, low: false }, 'fist'); return; }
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
    const others: Actor[] = [...(this.crowd?.everyone() ?? []), ...(this.horde?.all ?? []), ...(this.about ? [mira] : [])].filter((a) => !a.doll);
    const spots = new Map<Bodied, Actor>();
    for (const a of others) spots.set({ x: a.walker.x, z: a.walker.z, firm: a === mira || this.crowd!.police.includes(a) ? 0.3 : 0 }, a);
    const me: Bodied = { x: feet.x, z: feet.z, firm: 0.5 };
    const here = !away && !body.down && !this.waking && !this.driving && Math.abs(feet.y - STREET_Y) < 2.5;
    const met = apart([...spots.keys(), ...(here ? [me] : [])], (x, z) => this.floor.open(x, z));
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
      const dead = this.horde?.all.includes(a as Dead) ? (a as Dead) : null;
      if (dead) {
        // They do not mind being run into, but they weigh what they weigh.
        if (fast > BUMP) { dead.hit('chest', [a.walker.x - way.x * 0.17, a.y + 1.25, a.walker.z - way.z * 0.17], [way.x, 0, way.z], 0, fast * (rider.scooter ? 11 : 6.5), 'wheels', false); this.sounds.play('hit', undefined, 0.6); this.bumped = 0.4; if (rider.scooter && fast > 6) { if (fast > 7) this.horde!.bowl(dead, [way.x, 0, way.z], fast); if (fast > 7 || Math.random() < 0.4) this.tumble(way, fast); } }
        continue;
      }
      if (fast > TACKLE) {
        // The one in the raincoat keeps their feet: they came for you.
        if (a === mira) a.stagger(way, 1.1, false);
        else a.strike({ x: way.x * fast * (fast > 7 ? 0.8 : 0.5), y: fast > 7 ? 1.9 : 0.9, z: way.z * fast * (fast > 7 ? 0.8 : 0.5), damage: 0, low: false }, fast > 7 ? 7 : 2.5);
        this.sounds.play('hit', undefined, 0.8);
        this.me.play('hit', false, 1.4);
        this.bumped = 0.75;
        if (rider.scooter && fast > 7) this.tumble(way, fast); else rider.stepOff();
      } else if (fast > BUMP) {
        a.stagger(way, 0.45, false);
        this.sounds.play('hit', undefined, 0.35);
        this.bumped = 0.35;
        this.mind(a);
      } else if (fast > 0.6) {
        // Shoulder against shoulder: both give, and one of them says so.
        a.push(way, 5 + fast * 3);
        this.me.flex.knock(way.x * Math.cos(yaw) - way.z * Math.sin(yaw) > 0 ? 'upperarm_l' : 'upperarm_r', { x: feet.x, y: feet.y + 1.35, z: feet.z }, { x: -way.x, y: 0, z: -way.z }, 9);
        this.mind(a);
      }
    }
    this.touching = now;
  }

  /** Over the handlebars. */
  private tumble(way: { x: number; z: number }, fast: number): void {
    this.strike({ x: way.x * fast * 0.62, y: 1.5 + fast * 0.12, z: way.z * fast * 0.62, damage: 5 + Math.max(0, fast - 6) * 4, low: false }, 'crash');
  }

  /** A wheel of some car went over someone. */
  private rolled(car: Car, at: { side: number; front: number }): void {
    car.wear.over(car.speed, at.side, at.front);
    if (car !== this.car || !this.driving) return;
    this.driving.speed *= 0.97;
    this.stage.player.lurch(0.3);
  }

  private minded = 0;
  /** Whoever was pushed may have something to say. */
  private mind(a: Actor): void {
    if (this.minded > 0 || a === this.mira || !this.crowd || this.crowd.police.includes(a)) return;
    this.minded = 6;
    const list = text.jakt.pushed;
    this.stage.hud.say(`”${list[Math.floor(Math.random() * list.length)]}”`, 2.5);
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

  /** The attack key goes down: a jerk if held, a shove with the arms up, the bar if there is one, else the fist. */
  attack(): void {
    if (this.hands.size) { this.jerk(); return; }
    if (this.grip || !this.arms.hasBar) { this.punch(); return; }
    if (this.body.down || this.body.rising || this.waking || this.stage.rider.scooter || this.driving) return;
    if (this.guarding) { this.shove(); return; }
    const { feet, pitch } = this.stage.player, { arms, going } = this;
    if (!arms.open) return;
    // The nearest in front is meant: at the head if it stands, down if it lies or crawls. Looking down aims low.
    const runs = this.stage.player.running && going.f > 2.6, foe = this.foe(runs ? 4.2 : 2.6);
    let height = pitch < -0.55 ? 0.45 : pitch < -0.32 ? 1.1 : 1.58;
    if (foe) {
      this.face(Math.atan2(foe.walkerX - feet.x, foe.walkerZ - feet.z));
      if (foe.low) height = 0.25;
      else if (height > 1.2) height = foe.dead.person.bones.get('head')!.getWorldPosition(CHEST).y + 0.1 - feet.y;
    } else this.face(this.stage.player.yaw + Math.PI);
    // The switchboard is stepped up to as they are.
    const board = !foe && this.inside && this.board && Math.hypot(feet.x - BOARD.x, feet.z - BOARD.z) < 2.4 && Math.sin(this.square!) * (BOARD.x - feet.x) + Math.cos(this.square!) * (BOARD.z - feet.z) > 0 ? this.board.near(feet) : null;
    const far = foe ? Math.hypot(foe.walkerX - feet.x, foe.walkerZ - feet.z) : 9, turned = this.counter > 0 && foe !== null && !foe.low;
    // What one is doing decides which blow it is; without the breath for it, a plain one.
    let blow: Stroke | null = turned ? 'over' : foe?.dead.doll ? 'finish' : runs && !this.winded && (far > 1.5 || !foe) ? 'leap' : foe && !foe.low && going.f < -0.45 ? 'stab' : foe && !foe.low && Math.abs(going.s) > 0.55 && Math.abs(going.s) > Math.abs(going.f) ? 'sweep' : null;
    if (blow && !turned && this.breath < WORTH[blow].breath) blow = null;
    if (blow === 'sweep') height = 0.3;
    else if (blow === 'stab') height = 1.25;
    arms.spent = this.breath < WORTH.over.breath;
    if (!arms.start(height, blow, turned)) return;
    this.score.struck();
    this.met = false;
    this.lunge = foe ?? (board ? { at: board } : null);
    this.lunged = 0;
    this.counter = 0;
    this.habits.blow();
    this.breath = Math.max(0, this.breath - WORTH[blow ?? 'left'].breath * (arms.third ? THIRD.breath : 1) * (turned ? 0 : 1));
    if (blow === 'leap') this.sounds.play('gasp', undefined, 0.5);
  }

  /** Whom a blow is stepped into, and how far the step has come. */
  private lunge: { dead: Dead; low: boolean } | { at: { x: number; z: number } } | null = null;
  private lunged = 0;
  private step(dt: number): void {
    const { lunge, arms, stage } = this, { feet } = stage.player, leaps = arms.swinging === 'leap';
    if (leaps && !lunge && arms.hop > 0) { const x = Math.sin(this.me.root.rotation.y) * dt * 4, z = Math.cos(this.me.root.rotation.y) * dt * 4; if (this.floor.open(feet.x + x, feet.z + z)) stage.player.carry(CHEST.set(x, 0, z)); return; }
    if (!lunge || !arms.busy) { this.lunge = null; return; }
    // What counts is where the head is, or what lies there: far enough off for the end of the bar, not the hand.
    const at = 'at' in lunge ? lunge.at : lunge.dead.doll ? lunge.dead.doll.points[4] : lunge.dead.person.bones.get('head')!.getWorldPosition(EYE), dx = at.x - feet.x, dz = at.z - feet.z, off = Math.hypot(dx, dz) || 1;
    const go = Math.max(-dt * 2.4, Math.min(off - (arms.swinging === 'finish' ? 0.5 : 'at' in lunge || lunge.low ? 0.8 : arms.swinging === 'stab' ? 1.12 : arms.heavy ? 0.9 : 0.94), dt * (leaps ? 7.5 : 2.8), (leaps ? 3.1 : arms.swinging === 'finish' ? 1.6 : 0.55) - this.lunged));
    if (Math.abs(go) <= 0.001 || this.lunged < -0.35 || !this.floor.open(feet.x + (dx / off) * go, feet.z + (dz / off) * go)) return;
    this.lunged += go;
    stage.player.carry(CHEST.set((dx / off) * go, 0, (dz / off) * go));
  }

  /** Whom a blow is meant for: near, and about where one looks. */
  private foe(far: number): { dead: Dead; walkerX: number; walkerZ: number; low: boolean } | null {
    const { feet, yaw } = this.stage.player, wx = -Math.sin(yaw), wz = -Math.cos(yaw);
    let best: { dead: Dead; walkerX: number; walkerZ: number; low: boolean } | null = null, most = 0.35;
    for (const d of this.horde?.all ?? []) {
      if (d.dead) continue;
      const at = d.doll ? d.doll.points[4] : d.person.root.position, ahead = d.crawling ? 0.7 : 0;
      const x = at.x + Math.sin(d.walker.yaw) * ahead, z = at.z + Math.cos(d.walker.yaw) * ahead, dx = x - feet.x, dz = z - feet.z, off = Math.hypot(dx, dz) || 0.1;
      if (off > far) continue;
      const score = (dx * wx + dz * wz) / off - off * 0.22 + (d.doll ? -0.25 : 0) + (off < 1.2 ? 0.25 : 0);
      if (score > most - 0.6 && (dx * wx + dz * wz) / off > 0.1 && (!best || score > most)) { most = score; best = { dead: d, walkerX: x, walkerZ: z, low: d.doll !== null || d.crawling }; }
    }
    return best;
  }

  /** The body turned to something for as long as a blow takes. */
  private face(yaw: number): void { this.square = yaw; this.squared = 0.75; }

  /** Both arms out: whoever is before them goes back a step, or down. */
  private shove(): void {
    if (this.me.busy || this.breath < 0.1) return;
    const { feet } = this.stage.player, foe = this.foe(1.7);
    this.face(foe ? Math.atan2(foe.walkerX - feet.x, foe.walkerZ - feet.z) : this.stage.player.yaw + Math.PI);
    this.me.play('hit', false, 2.4);
    this.sounds.play('whoosh');
    this.breath = Math.max(0, this.breath - 0.12);
    this.guardFor = 0;
    for (const d of this.horde?.all ?? []) {
      if (!d.able) continue;
      const dx = d.walker.x - feet.x, dz = d.walker.z - feet.z, off = Math.hypot(dx, dz) || 0.1, way: V3 = [dx / off, 0.05, dz / off];
      if (off > 1.5 || way[0] * Math.sin(this.square!) + way[2] * Math.cos(this.square!) < 0.4) continue;
      d.hit('chest', [d.walker.x - way[0] * 0.17, d.y + 1.28, d.walker.z - way[2] * 0.17], way, 0, 46 * Math.min(1.7, d.heft), 'light', false);
      this.sounds.play('hit', undefined, 0.6);
    }
  }

  reload(): void { if (this.arms.gun.reload()) this.sounds.play('load'); }

  /** Pulls the trigger. */
  shoot(): void {
    const { arms, sounds, horde, stage } = this, { player } = stage, { camera, feet } = player;
    if (this.body.down || this.waking || !arms.aiming || arms.aim < 0.75) return;
    if (!arms.shoot()) { if (arms.gun.ready) { sounds.play('click'); this.reload(); } return; }
    const from = arms.muzzle(new Vector3()), way = CHEST.copy(arms.at).sub(from).normalize().clone(), s = arms.gun.spread - 0.022;
    way.x += (Math.random() - 0.5) * 2 * s; way.y += (Math.random() - 0.5) * 2 * s; way.z += (Math.random() - 0.5) * 2 * s;
    way.normalize();
    sounds.play('shot');
    this.score.struck();
    horde?.fx.fire(from);
    horde?.fx.shell(from.clone().addScaledVector(way, -0.12), new Vector3(-way.z * 1.7 + (Math.random() - 0.5), 1.9 + Math.random() * 0.6, way.x * 1.7 + (Math.random() - 0.5)), feet.y);
    // The hand is thrown up, and comes down almost where it was.
    player.pitch = Math.min(1.2, player.pitch + 0.022 + Math.random() * 0.012);
    player.yaw += (Math.random() - 0.5) * 0.014;
    this.recoil += 0.02;
    const wall = this.wall(from, way, 140), far = wall?.d ?? 140, w: V3 = [way.x, way.y, way.z], hit = horde?.shot([from.x, from.y, from.z], w, far) ?? null;
    const other = this.bystander(from, way, hit?.d ?? far);
    if (other) {
      const flat = { x: way.x, z: way.z };
      other.strike({ x: flat.x * 1.5, y: 0.4, z: flat.z * 1.5, damage: 80, low: false }, other === this.mira ? 7 : Infinity);
      // Mira takes it, and gets up again: the night cannot be done alone.
      if (other !== this.mira) this.crime('police');
    } else if (hit) {
      this.score.hit();
      const r = horde!.strike(hit.dead, hit.part, hit.at, w, hit.part === 'head' ? 118 : 72, hit.part.startsWith('calf') || hit.part.startsWith('thigh') ? 34 : 19, 'shot');
      sounds.play(hit.part === 'head' ? 'crack' : 'splat', { x: hit.at[0], y: hit.at[1], z: hit.at[2] });
      this.landed(r.dead ? 0.05 : 0.02);
    } else if (wall) {
      const at = from.clone().addScaledVector(way, wall.d);
      if (this.inside && this.board?.at(at)) this.hitBoard(42, at);
      horde?.fx.spark(at, wall.normal, 9, 3.4);
      if (at.y > feet.y + 0.02 || wall.normal.y < 0.5) horde?.fx.mark(at, wall.normal);
      sounds.play(wall.d < 40 ? 'click' : 'step', at);
    }
    horde?.noise([feet.x, feet.z], LOUD);
    this.crowd?.alarm(feet.x, feet.z, 70);
    if (!horde?.want && !this.lab && !hit) this.crime('theft');
    camera.updateMatrixWorld();
  }
  private recoil = 0;

  /** Someone alive in the way of a shot. */
  private bystander(from: Vector3, way: Vector3, far: number): Actor | null {
    let best: Actor | null = null;
    for (const a of [...(this.crowd?.everyone() ?? []), ...(this.about ? [this.mira] : [])]) {
      if (a.doll) continue;
      const t = (a.walker.x - from.x) * way.x + (a.walker.z - from.z) * way.z;
      if (t < 0 || t > far || Math.hypot(from.x + way.x * t - a.walker.x, from.z + way.z * t - a.walker.z) > 0.24) continue;
      const y = from.y + way.y * t - a.y;
      if (y > 0 && y < 1.8) { best = a; far = t; }
    }
    return best;
  }

  /** The picture stands for a moment: the weight of it. */
  private landed(seconds: number): void { this.stop = Math.max(this.stop, seconds); }

  /** Hands on the player: a jerk loosens the one that holds hardest. */
  private jerk(): void {
    this.holds.jerk();
    this.sounds.play('whoosh', undefined, 0.6);
    const { feet } = this.stage.player;
    for (const d of this.hands) { const dx = d.walker.x - feet.x, dz = d.walker.z - feet.z, off = Math.hypot(dx, dz) || 1; d.person.flex.knock('chest', { x: d.walker.x, y: d.y + 1.3, z: d.walker.z }, { x: dx / off, y: 0, z: dz / off }, 12); }
    this.me.flex.knock('chest', { x: feet.x, y: feet.y + 1.35, z: feet.z }, { x: Math.sin(this.me.root.rotation.y), y: 0, z: Math.cos(this.me.root.rotation.y) }, 14);
  }

  /** One of them closes its hands: off the arms that are up, or on. */
  private grabbed(d: Dead): void {
    const { body, stage } = this, { feet } = stage.player;
    if (body.down || body.rising || this.waking) return;
    if (this.driving) return;
    const dx = d.walker.x - feet.x, dz = d.walker.z - feet.z, off = Math.hypot(dx, dz) || 1, yaw = this.me.root.rotation.y;
    if (this.guarding && (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / off > 0.1) {
      this.habits.guard();
      if (this.upFor < PARRY.early) {
        // Put up just as the hands close: thrown off, and wide open for a moment.
        d.hit('chest', [d.walker.x, d.y + 1.3, d.walker.z], [dx / off, 0.05, dz / off], 0, 30, 'light', false);
        d.reels = Math.max(d.reels, PARRY.open + 0.3);
        this.counter = PARRY.open;
        this.cheer = CHEER;
        this.parries++;
        if (this.tasks.parried()) this.rewarded();
        this.guardFor = 0;
        this.sounds.play('parry');
        this.horde?.fx.spark({ x: feet.x + (dx / off) * 0.45, y: feet.y + 1.4, z: feet.z + (dz / off) * 0.45 }, { x: dx / off, y: 0.5, z: dz / off }, 8, 2);
        this.landed(0.11);
        stage.player.lurch(0.25);
        this.breath = Math.min(1, this.breath + 0.12);
        return;
      }
      // Turned off with the arms: it stumbles past, open.
      d.hit('chest', [d.walker.x, d.y + 1.2, d.walker.z], [dx / off, 0, dz / off], 0, 24, 'light', false);
      this.sounds.play('punch', undefined, 0.5);
      this.breath = Math.max(0, this.breath - 0.06);
      return;
    }
    stage.rider.stepOff();
    if (!this.hands.size) { Object.assign(this.holds, { hold: 1, time: 0 }); this.bite = 0.7; this.both = 0; stage.player.resetInput(); stage.hud.say(stage.touchMode ? text.jakt.heldTouch : text.jakt.held, 3); }
    this.hands.add(d);
    d.holding = true;
    this.arms.stop();
    this.sounds.play('gasp');
  }

  parries = 0;

  /** While they have hold: what it costs, and the way out of it. */
  private struggle(dt: number, away: boolean): void {
    const { hands, holds, body, marks, me, stage } = this, { feet } = stage.player;
    for (const d of hands) if (!d.holding || !d.able || d.distance(feet) > 1.7) { d.holding = false; hands.delete(d); }
    if (away) { for (const d of hands) d.holding = false; hands.clear(); }
    if (!hands.size) return;
    for (const d of hands) { d.walker.yaw += Math.atan2(Math.sin(Math.atan2(feet.x - d.walker.x, feet.z - d.walker.z) - d.walker.yaw), Math.cos(Math.atan2(feet.x - d.walker.x, feet.z - d.walker.z) - d.walker.yaw)) * Math.min(1, dt * 8); }
    this.bite -= dt;
    if (this.bite <= 0) {
      this.bite = 0.95 / hands.size;
      const d = [...hands][Math.floor(Math.random() * hands.size)], dx = feet.x - d.walker.x, dz = feet.z - d.walker.z, off = Math.hypot(dx, dz) || 1, way = { x: dx / off, z: dz / off };
      body.hurt(11, 'bite');
      marks.spray(feet.x, feet.y + 1.4, feet.z, way, 12, 1.4);
      if (marks.bloody) me.blood.value = Math.min(0.7, me.blood.value + 0.04);
      me.flex.knock('upperarm_l', { x: feet.x, y: feet.y + 1.4, z: feet.z }, { x: way.x, y: 0, z: way.z }, 13);
      this.sounds.play('splat');
      this.sounds.play('gasp', undefined, 0.8);
      if (body.health <= 0) { this.strike({ x: way.x * 1.2, y: 0.4, z: way.z * 1.2, damage: 100, low: false }, 'bite'); return; }
    }
    this.both = hands.size > 1 ? this.both + dt : 0;
    if (this.both > 1.7) { const [d] = hands; this.strike({ x: Math.sin(d.walker.yaw) * 1.6, y: 0.5, z: Math.cos(d.walker.yaw) * 1.6, damage: 14, low: false }, 'bite'); return; }
    if (holds.update(dt) !== 'loose') { holds.time = 0; return; }
    for (const d of hands) {
      const dx = d.walker.x - feet.x, dz = d.walker.z - feet.z, off = Math.hypot(dx, dz) || 1;
      d.holding = false;
      d.hit('chest', [d.walker.x, d.y + 1.3, d.walker.z], [dx / off, 0.05, dz / off], 0, 36 * d.heft, 'light', false);
      // However heavy it is, it has to come again.
      d.reels = Math.max(d.reels, 0.8);
    }
    hands.clear();
    this.sounds.play('whoosh');
    this.breath = Math.max(this.breath, 0.5);
  }

  /** How long the arms have been where they are, and what the others make of it. */
  private learn(dt: number): void {
    const { habits, horde } = this, up = this.guarding;
    // Let down only for an instant they were never down.
    if (up) { if (this.downFor > 0.2) this.upFor = 0; this.upFor += dt; this.downFor = 0; } else this.downFor += dt;
    this.counter = Math.max(0, this.counter - dt);
    this.cheer = Math.max(0, this.cheer - dt);
    habits.update(dt);
    if (!horde) return;
    const { lesson } = habits;
    horde.lesson = this.night ? lesson : null;
    if (!this.night || !lesson || this.taught.has(lesson)) return;
    this.taught.add(lesson);
    this.message(lesson === 'arms' ? 'learnBlows' : 'learnGuard');
  }

  /** The weapons and those they are for, every frame. */
  private fight(dt: number, real: number, now: { aboard: boolean; under: boolean }): void {
    const { arms, horde, stage, body, sounds } = this, { player, rider } = stage, { feet, camera } = player;
    const away = now.aboard || now.under, free = !body.down && !body.rising && !this.waking && !this.driving && !rider.scooter && !away;
    this.minded = Math.max(0, this.minded - dt);
    this.squared = Math.max(0, this.squared - dt);
    arms.aiming = this.aimKey && free && arms.gun.owned && !this.hands.size && !arms.busy;
    if (arms.aiming) {
      // At whatever is under the middle of the picture, as it was last drawn: the camera is moved behind the shoulder later in the frame.
      CHEST.set(-Math.sin(player.yaw) * Math.cos(player.pitch), Math.sin(player.pitch), -Math.cos(player.yaw) * Math.cos(player.pitch));
      const wall = this.wall(EYE.copy(this.rear.lengthSq() ? this.rear : camera.position).addScaledVector(CHEST, 0.9), CHEST, 120), hit = horde?.shot([EYE.x, EYE.y, EYE.z], [CHEST.x, CHEST.y, CHEST.z], wall?.d ?? 120);
      arms.at.copy(EYE).addScaledVector(CHEST, Math.max(1.4, hit?.d ?? wall?.d ?? 60));
      this.square = player.yaw + Math.PI;
      this.squared = 0.25;
    } else if (this.guarding) {
      // The arms are put up toward whoever is nearest in front, or where one looks.
      const foe = this.foe(2.2);
      this.square = foe ? Math.atan2(foe.walkerX - feet.x, foe.walkerZ - feet.z) : player.yaw + Math.PI;
      this.squared = 0.15;
    } else if (this.squared <= 0) this.square = null;
    if (this.recoil > 0) { const back = Math.min(this.recoil, dt * 0.12); player.pitch -= back; this.recoil -= back; }
    if (arms.gun.update(dt, dt > 0 ? player.stepped / dt : 0)) sounds.play('click');
    if (!free) arms.stop();
    const near = horde?.all.some((d) => !d.dead && d.distance(feet) < 7) ?? false;
    arms.alert = near && free;
    this.step(dt);
    const did = arms.update(dt, horde, this.winded);
    if (did.began) { sounds.play('whoosh', undefined, arms.heavy ? 1.5 : 1); if (arms.swinging === 'over') this.breath = Math.max(0, this.breath - WORTH.over.breath); }
    this.learn(dt);
    if (did.struck.length && !this.met) { this.met = true; this.score.hit(); }
    for (const h of did.struck) {
      const at = { x: h.touch.at[0], y: h.touch.at[1], z: h.touch.at[2] };
      sounds.play(h.touch.part === 'head' || h.off ? 'crack' : 'punch', at);
      if (h.touch.square < 0.45 && !h.killed) sounds.play('whoosh', at, 0.6);
      // A glance is hardly felt, a full one stands still for a moment.
      this.landed(h.killed ? 0.085 : 0.03 + 0.045 * h.touch.square + (h.tool === 'heavy' ? 0.025 : 0));
      player.lurch(h.third || h.tool === 'heavy' ? 0.22 : 0.12);
      if (h.third) sounds.play('third', at);
      if (h.killed || h.touch.square > 0.6) this.cheer = CHEER;
    }
    if (did.wall && this.inside && this.board?.at(did.wall)) { if (!this.met) { this.met = true; this.score.hit(); } }
    if (did.wall && this.inside && this.board?.at(did.wall)) this.hitBoard(arms.heavy ? 62 : 34, did.wall);
    if (did.wall) { sounds.play('clang', did.wall); horde?.fx.spark(did.wall, { x: feet.x - did.wall.x, y: 0.4, z: feet.z - did.wall.z }, 10, 2.6); this.landed(0.04); this.me.flex.knock('lowerarm_r', did.wall, { x: feet.x - did.wall.x, y: 0.2, z: feet.z - did.wall.z }, 16); }
    if (!horde) return;
    const speed = this.driving ? Math.abs(this.driving.speed) : rider.scooter ? rider.scooter.speed : dt > 0 ? player.stepped / dt : 0;
    this.heard -= dt;
    if (this.heard <= 0 && speed > 0.3 && !away) { this.heard = 0.5; horde.noise([feet.x, feet.z], this.driving ? 34 : noiseOf(speed, this.sneaking, !!rider.scooter)); }
    const { grabbed } = horde.update(dt, real, { feet, up: !away && !body.down && !body.rising && !this.waking, safe: this.driving !== null, sneaking: this.sneaking, held: this.hands.size > 0, yaw: this.me.root.rotation.y }, this.traffic.cars, this.out.trams, now.under, camera);
    for (const d of grabbed) this.grabbed(d);
    this.struggle(dt, away || body.down !== null);
    this.round(dt);
    if (this.lab) this.practise();
  }
  private heard = 0;
  /** The blow that is under way has met someone. */
  private met = false;

  /** The practice ground: always one of them, and someone who only stands there. */
  practise(): void {
    const { horde, arms, stage } = this;
    if (!horde) return;
    if (!arms.hasBar) { arms.hasBar = true; arms.gun.give(99); this.traffic.most = 3; if (this.crowd) this.crowd.most = 1; }
    if (this.crowd) this.crowd.most = 1;
    horde.want = Number(new URLSearchParams(location.search).get('labb')) || 1;
    horde.from = [7, 14];
    this.body.health = Math.max(35, this.body.health);
    void stage;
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
    me.root.position.set(at.x, at.y + this.arms.hop * 0.42, at.z);
    // Turned to whom it fights, whichever way the feet go.
    const to = this.square ?? at.yaw, off = Math.atan2(Math.sin(to - this.facing), Math.cos(to - this.facing));
    this.facing = this.square === null && !this.wasSquare ? at.yaw : this.facing + off * Math.min(1, dt * 16);
    this.wasSquare = this.square !== null || Math.abs(off) > 0.05;
    me.root.rotation.y = this.facing;
    me.riding = at.riding;
    me.sneaking = this.sneaking || body.rising;
    me.update(dt, at.speed);
    this.shade.set(at.x, at.y, at.z, 0.42, 0.42, 0, me.root.visible ? 0.6 : 0);
    body.walk(dt, Math.min(1, Math.hypot(at.x - this.was.x, at.z - this.was.z)));
    this.was.set(at.x, at.y, at.z);
  }

  private facing = 0;
  private wasSquare = false;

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
    if (this.night) return;
    const first = this.wanted.stars === 0;
    if (!this.wanted.crime(what)) return;
    this.sounds.play('siren');
    if (this.crowd) this.crowd.last = [this.stage.player.feet.x, this.stage.player.feet.z];
    if (first) this.story.remark('stars');
  }

  get offer(): string | null {
    if (this.body.down || this.waking) return null;
    if (this.driving) return this.car?.wear.dead ? text.jakt.wreck : text.jakt.carOff;
    if (this.gunHere) return text.jakt.takeGun;
    return this.near && !this.stage.rider.scooter ? text.jakt.car : null;
  }

  use(): boolean {
    if (this.driving) { this.getOut(); return true; }
    if (this.gunHere) { this.me.play('pick', false, 1.3); this.sounds.play('load'); this.night!.armedWith().forEach((b) => this.happens(b)); return true; }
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
    if (this.night) {
      // Whoever drove has run: the cars stand where they were left.
      traffic.most = stage.touchMode ? 4 : 7;
      for (const c of traffic.cars) if (!c.parked && c !== this.car && Math.random() < dt * 0.5) traffic.leave(c);
    }
    traffic.update(dt, out);
    this.near = null;
    for (const c of traffic.cars) this.worn(c, dt, now.under);
    for (const c of traffic.cars) {
      if (c === this.car) continue;
      const d = Math.hypot(c.x - feet.x, c.z - feet.z);
      if (d < 5 && !away && !c.wear.dead && inFootprint(c.foot, feet.x, feet.z, 1.1) && Math.abs(c.speed) < 3) this.near = c;
      if (away || this.driving) continue;
      if (Math.abs(c.speed) > DEADLY && inFootprint(c.foot, feet.x, feet.z, 0.28) && !body.down) { this.strike(blowOf(c.foot, c.speed, feet.x, feet.z, true)); c.speed *= 0.45; c.notice = 9; }
      else if (d < 22 && c.notice > 0.5 && c.speed > 1 && Math.random() < dt * 0.9) this.sounds.play('horn', { x: c.x, y: feet.y + 1, z: c.z });
    }
    // Mira does not look round either.
    if (this.about && !this.mira.doll) for (const c of traffic.cars) if (Math.abs(c.speed) > DEADLY && inFootprint(c.foot, this.mira.walker.x, this.mira.walker.z, 0.25)) this.mira.strike(blowOf(c.foot, c.speed, this.mira.walker.x, this.mira.walker.z, true), 8);
    const done = over(story);
    if (crowd) {
      for (const a of crowd.update(dt, feet, traffic.cars, this.car, out.trams, now.under)) { this.car?.wear.ran(this.driving?.speed ?? 0); this.crime(crowd.police.includes(a) ? 'police' : 'ran over'); }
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

  /** What a car has been through: how it rocks, smokes, and what its tyres leave behind. */
  private worn(c: Car, dt: number, hidden: boolean): void {
    const { wear } = c, fast = Math.abs(c.speed), y = this.heights.get(c) ?? STREET_Y, sin = Math.sin(c.yaw), cos = Math.cos(c.yaw);
    wear.update(dt);
    if (hidden) return;
    if (wear.tracks > 0 && fast > 0.5) {
      const was = Math.floor(wear.tracks / 1.1);
      wear.tracks = Math.max(0, wear.tracks - fast * dt);
      const back = -1.35 * Math.sign(c.speed), much = 0.25 + 0.6 * (wear.tracks / TRACKS);
      if (Math.floor(wear.tracks / 1.1) !== was) for (const s of this.stage.touchMode ? [0.8] : [0.8, -0.8]) this.marks.lay('smear', c.x + sin * back + cos * s, y + 0.3, c.z + cos * back - sin * s, 0.13, c.yaw, 0.66, much);
    }
    if (wear.smokes && this.horde && Math.random() < dt * (wear.dead ? 9 : 5) && Math.hypot(c.x - this.stage.player.feet.x, c.z - this.stage.player.feet.z) < 60) this.horde.fx.puff({ x: c.x + sin * 1.6 + (Math.random() - 0.5) * 0.8, y: y + 1, z: c.z + cos * 1.6 + (Math.random() - 0.5) * 0.8 }, { x: sin * c.speed * 0.4, y: 1.1 + Math.random() * 0.6, z: cos * c.speed * 0.4 }, 0.55, 2.2, wear.dead ? 1.3 : 0.8);
  }

  /** The player's car: where the player is, as far as the walls and the others let it. */
  private wheel(car: Car, d: Driving): void {
    const { feet } = this.stage.player, way = Math.sign(d.speed) || 1, { wear } = car;
    d.power = wear.power;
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
      o.wear.crash(d.crash * 0.8);
      break;
    }
    const { crash } = d;
    d.crash = 0;
    if (crash <= 2.5) return;
    wear.crash(crash);
    this.sounds.play('crash', undefined, Math.min(1, crash / 9));
    this.stage.player.lurch(Math.min(1, crash / 12));
    if (crash > 7) this.sounds.play('glass');
    // The belt takes the first of it.
    if (crash > 5 && this.body.hurt((crash - 5) * 7.5, 'crash')) this.strike({ x: sin * way * crash * 0.3, y: 1.6, z: cos * way * crash * 0.3, damage: 0, low: true }, 'crash');
  }

  /** Behind the car, as far as the walls let it. */
  /** Close behind the right shoulder while one aims, and nearer than usual in a fight. */
  private shoulder(real: number): void {
    const { player, physics } = this.stage, { camera, feet } = player;
    this.back2 += ((this.arms.aiming ? 1 : 0) - this.back2) * (1 - Math.exp(-real * 13));
    const fov = settings.value.fov - this.back2 * 17;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
    if (this.back2 <= 0.02 || this.body.down) { if (this.back2 < 0.02) this.back2 = 0; return; }
    const { pitch, yaw } = player, sin = Math.sin(yaw), cos = Math.cos(yaw), k = this.back2;
    const far = 3.3 - 1.95 * k, side = 0.42 + 0.12 * k, p = Math.max(-1.1, Math.min(0.9, pitch - 0.1 * (1 - k)));
    const from = { x: feet.x, y: feet.y + 1.62, z: feet.z }, out = { x: sin * Math.cos(p) * far + cos * side, y: -Math.sin(p) * far + 0.02, z: cos * Math.cos(p) * far - sin * side };
    const long = Math.hypot(out.x, out.y, out.z), dir = { x: out.x / long, y: out.y / long, z: out.z / long };
    const hit = physics.world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, dir, new physics.R.Ball(0.18), 0, long, true, undefined, undefined, player.collider);
    const room = hit ? Math.max(0.3, hit.time_of_impact) : long;
    camera.position.copy(this.rear.set(from.x + dir.x * room, Math.max(feet.y + 0.35, from.y + dir.y * room), from.z + dir.z * room));
    camera.rotation.set(p, yaw, 0);
  }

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
    const real = dt / this.tempo;
    const { x: px, y: py } = player.feet, was = this.inside, [f, s] = player.wanted, pace = player.running ? 4 : 1.6;
    Object.assign(this.going, { f: f * pace, s: s * pace });
    this.inside = now.under && this.night !== null && py > STREET_Y - 5 && px > 12 && px < 110;
    if (this.inside !== was) this.threshold();
    const here = { aboard: now.aboard, under: now.under && !this.inside };
    this.stop = Math.max(0, this.stop - real);
    this.tempo = body.tempo * (this.stop > 0 ? 0.06 : 1);
    this.clock = now.clock;
    const running = player.stepped > 0 && player.running && !this.sneaking;
    this.breath = Math.max(0, Math.min(1, this.breath + (running ? -dt / BREATH.out : dt / BREATH.back)));
    if (this.breath === 0) this.winded = true;
    else if (this.breath > 0.35) this.winded = false;
    player.pace = this.grip || this.hands.size ? 0 : (this.arms.aiming || this.arms.busy ? 0.5 : 1) * (this.bumped > 0 || this.guarding ? 0.45 : 1) * (this.sneaking || body.rising ? SNEAK : PACE * (body.health < 40 ? 0.88 : 1) * (this.winded && running ? BREATH.winded : 1));
    if (body.down && !this.waking) {
      if (!body.dead) { if (body.still) this.stand(); }
      else if (body.over) this.killed();
      else if (body.told) this.panel.setDead(body.why);
    }
    if (!this.panel.asking) {
      this.street(dt, now);
      this.chase(dt, here);
      this.bodies(dt, here.under || here.aboard);
      this.fight(dt, real, here);
      this.nightly(dt);
      this.dressings(dt);
      const { feet } = player;
      if (!this.lab) for (const beat of story.update(dt, { player: [feet.x, feet.z], mood: this.about ? this.hunter.mood : null, up: !body.down && !this.waking && !now.under })) this.happen(beat);
    }
    this.show();
    this.meters();
    this.marks.update(dt, uniforms.uWet.value);
    if (this.driving) this.follow(dt, this.driving);
    else this.shoulder(real);
    this.debugCam?.();
  }
  private clock = '';
  private winded = false;

  /** The one in the raincoat: what they sense, what they do, and what comes of it. */
  private chase(dt: number, now: { aboard: boolean; under: boolean }): void {
    const { mira, hunter, body, stage } = this, { player, trams } = stage, { feet } = player, w = mira.walker;
    if (!this.about) { mira.person.root.visible = false; return; }
    if (this.night) { this.company(dt); return; }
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
    body.hurt(Math.max(0, Math.min(24, body.health - 12)), 'fist');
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
    const mira = id.startsWith('mira');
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
    this.ally = n === 2;
    this.stage.hud.say(t.said[n], 8);
    this.fall('call');
  }
  /** What was done with the parcel: 0 left at the door, 1 opened, 2 taken along with Mira; null before that. */
  ending: number | null = null;
  /** And in the end: 0 answered, 1 let it ring. */
  finale: number | null = null;

  /** The night begins, or goes on from a place got to before. */
  private fall(act: 'call' | 'station'): void {
    const { stage, arms } = this;
    this.night = new Night(stage.touchMode, act);
    this.wanted.clear();
    this.crowd?.clear();
    if (this.crowd) this.crowd.most = 0;
    for (const c of this.traffic.cars) if (c !== this.car) this.traffic.leave(c);
    if (act === 'station') { arms.hasBar = true; arms.gun.give(8); this.about = this.ally; }
  }

  /** Goes on at Domkyrkan (0), Brunnsparken (1) or outside Grand Central (2). */
  resume(place: number, ally = false): void {
    this.story.end();
    this.box.visible = false;
    this.ally = ally;
    this.about = true;
    const at: Pt = [[DOOR[0] - 3, DOOR[1]], CAR_AT, [STATION[0] - 14, STATION[1]]][place] as Pt, c = this.ground.nearest(at[0], at[1], 20, OPEN), [x, z] = c < 0 ? at : this.ground.at(c);
    const to: Pt = place === 0 ? CAR_AT : STATION, yaw = Math.atan2(-(to[0] - x), -(to[1] - z));
    this.checkpoint = { at: [x, z], yaw };
    void this.dark(() => { this.put(x, z, yaw); this.fall(place === 0 ? 'call' : 'station'); const m = this.ground.somewhere(x, z, 3, 7, Math.random); if (m) this.mira.place(...m); });
  }

  /** The pistol lies in the car beside one. */
  private get gunHere(): boolean {
    const { patrolCar: c, night } = this, { feet } = this.stage.player;
    return !!c && night?.act === 'brunn' && !this.body.down && Math.hypot(c.x - feet.x, c.z - feet.z) < 3.4;
  }

  /** The height of the hall's floor, and of the escalators down from it. */
  private deep(x: number, z: number): number {
    const { physics, player } = this.stage;
    const hit = physics.world.castRay(new physics.R.Ray({ x, y: STREET_Y + 1.4, z }, { x: 0, y: -1, z: 0 }), 5.4, true, undefined, undefined, player.collider);
    return hit ? STREET_Y + 1.4 - hit.timeOfImpact : STREET_Y;
  }

  /** In through the station's doors, or out: other ground to walk on, and those outside stay there. */
  private threshold(): void {
    const { horde, mira, stage } = this, { wells } = stage;
    horde?.clear();
    this.arms.stop();
    if (this.inside && !this.hall) {
      const { physics, player } = stage, x0 = 17, z0 = -20, w = 89, h = 36, kinds = new Uint8Array(w * h);
      this.board ??= new Board(this.group, physics);
      physics.step(0);
      const shape = new physics.R.Cuboid(0.3, 0.6, 0.3), none = { x: 0, y: 0, z: 0, w: 1 };
      for (let i = 1; i < w - 1; i++) for (let j = 1; j < h - 1; j++) {
        const x = x0 + i + 0.5, z = z0 + j + 0.5, well = wells.find((q) => x > q.x0 - 5 && x < q.x1 + 0.2 && z > q.z0 && z < q.z1);
        if (!inRooms(x, z, 0.35) || (well && x < well.x1 - 5)) continue;
        const y = this.deep(x, z);
        if (y > STREET_Y + 0.3 || y < STREET_Y - 3.6 || physics.world.intersectionWithShape({ x, y: y + 1.12, z }, none, shape, undefined, undefined, player.collider)) continue;
        kinds[i * h + j] = OPEN;
      }
      this.hall = new Ground({ x0, z0, w, h, runs: '', points: [], drive: [] }, kinds);
    }
    if (horde) {
      horde.yard.ground = this.floor;
      // Up the escalators, both lanes of each.
      horde.gates = this.inside ? wells.flatMap((q): Pt[] => [-2.25, 2.25].map((s): Pt => [q.x1 - 4, (q.z0 + q.z1) / 2 + s])) : null;
    }
    mira.ground = mira.walker.ground = this.floor;
    if (this.about) this.beside(3, 6);
  }

  /** Mira to somewhere near. */
  private beside(near: number, far: number): void {
    const { feet } = this.stage.player, at = this.floor.somewhere(feet.x, feet.z, near, far, Math.random);
    if (at) this.mira.place(...at);
  }

  /** Mira, once on one's side: near one, and at whoever comes near. */
  private company(dt: number): void {
    const { mira, horde, stage, sounds } = this, { feet } = stage.player, w = mira.walker, far = mira.distance(feet);
    if (!this.ally && this.night!.act !== 'call' && this.night!.act !== 'first' && !this.visible(w.x, w.z)) this.about = false;
    if (far > 55 && !this.driving && !mira.doll) this.beside(10, 22);
    if (!mira.helpless) {
      let foe: Dead | null = null, best = this.ally ? 8 : 0;
      for (const d of horde?.up ?? []) { const off = Math.hypot(d.walker.x - w.x, d.walker.z - w.z); if (off < best && d.distance(feet) < 13) { best = off; foe = d; } }
      this.blowIn -= dt;
      if (foe && best < 1.3) {
        w.stand(dt, [foe.walker.x, foe.walker.z]);
        if (this.blowIn <= 0) {
          this.blowIn = this.cheer > 0 ? 0.7 : 1.25;
          mira.person.play('punch', false, 1.5);
          const head = foe.person.bones.get('head')!.getWorldPosition(CHEST), dx = foe.walker.x - w.x, dz = foe.walker.z - w.z, d = Math.hypot(dx, dz) || 1;
          horde!.strike(foe, 'head', [head.x, head.y + 0.08, head.z], [dx / d, 0, dz / d], this.cheer > 0 ? 55 : 38, this.cheer > 0 ? 34 : 24, 'light');
          sounds.play('punch', { x: head.x, y: head.y, z: head.z });
        }
      } else if (foe) w.go(dt, [foe.walker.x, foe.walker.z], 4.2, 1);
      else if (far > 4.5 && this.ally) w.go(dt, [feet.x, feet.z], far > 12 ? 6.2 : 3.2, 3);
      else w.stand(dt, [feet.x, feet.z]);
    }
    mira.update(dt, true);
  }

  /** The thing struck: while they still come it bites back. */
  private hitBoard(force: number, at: { x: number; y: number; z: number }): void {
    const { board, horde, sounds, body, me, stage } = this, { feet } = stage.player;
    if (!board || !this.night) return;
    const did = board.strike(force), way = { x: feet.x - BOARD.x, y: 0.4, z: feet.z - BOARD.z };
    horde?.fx.spark(at, way, 16, 4);
    if (did === 'shut') {
      if (this.night.act !== 'wave' || this.shocked > 0) return;
      this.shocked = 1.2;
      if (body.hurt(8, 'shock')) { this.strike({ x: Math.sign(way.x) * 3, y: 2, z: 0.4, damage: 0, low: false }, 'shock'); return; }
      me.play('hit', false, 1.6);
      me.flex.knock('chest', { x: feet.x, y: feet.y + 1.3, z: feet.z }, { x: Math.sign(way.x), y: 0, z: 0 }, 24);
      sounds.play('crack');
      stage.hud.say(text.jakt.shut, 4);
    } else {
      sounds.play('glass', at);
      for (let i = 0; i < 3; i++) horde?.fx.spark(board.face(CHEST), way, 7, 3);
      if (did === 'broken') { sounds.play('crash', at); this.landed(0.12); stage.player.lurch(0.6); }
    }
  }

  /** Whoever needs one and walks over it takes it. */
  private dressings(dt: number): void {
    const { stage, body, kits } = this, { feet } = stage.player, here = this.inside ? this.below : this.aid;
    const got = here.update(dt, [feet.x, feet.z], body.health, !body.down && !this.waking && !this.driving && !(stage.world.under && !this.inside));
    if (got) { body.health = Math.min(100, body.health + got); this.me.blood.value *= 0.5; this.sounds.play('dressing'); stage.hud.say(text.jakt.dressing, 2.5); }
    kits.begin();
    if (this.inside || !stage.world.under) for (const k of here.kits) if (k.gone <= 0 && Math.hypot(k.x - feet.x, k.z - feet.z) < 70) kits.put(SPOT.makeRotationY(k.x * 1.7).setPosition(k.x, this.inside ? this.deep(k.x, k.z) : stage.rider.groundAt(k.x, k.z), k.z));
    kits.end();
  }

  /** Those who only stand in the doorways, before; and all that happens after. */
  private nightly(dt: number): void {
    const { night, horde, stage, story, board } = this, { feet } = stage.player;
    if (!horde || this.lab) return;
    this.shocked = Math.max(0, this.shocked - dt);
    if (!night) {
      if ((story.chapter === 'carry' || story.chapter === 'hunted') && horde.all.length < 2 && Math.random() < dt * 0.11) {
        const at = this.ground.somewhere(feet.x, feet.z, 20, 40, Math.random);
        if (at && !this.visible(...at)) { const d = horde.add(at); d.ghost = true; d.walker.yaw = Math.atan2(feet.x - at[0], feet.z - at[1]); }
      }
      return;
    }
    if (night.act === 'brunn' && !this.patrolCar && Math.hypot(feet.x - CAR_AT[0], feet.z - CAR_AT[1]) < 185) {
      const [x, z] = this.ground.berth(...CAR_AT, 4, 45) ?? CAR_AT, car = new Car(9001, 0);
      Object.assign(car, { x, z, yaw: 2.2, parked: true });
      car.stamp();
      this.traffic.cars.unshift(car);
      this.marked.add(car);
      this.patrolCar = car;
      const beside = this.ground.nearest(x + 2.1, z + 0.6, 4);
      if (beside >= 0) this.aid.put(...this.ground.at(beside), true);
    }
    if (this.patrolCar && !this.traffic.cars.includes(this.patrolCar)) { this.marked.delete(this.patrolCar); this.patrolCar = null; }
    for (const b of night.update(dt, { player: [feet.x, feet.z], inside: this.inside, killed: horde.killed, smashed: board?.smashed ?? 0, up: !this.body.down && !this.waking })) this.happens(b);
    if (!this.night) return;
    this.stretch(night);
    horde.mix = mixOf(night.act, night.wave);
    if (this.night.act === 'free' && this.fought !== night.wave) { this.fought = night.wave; this.tasks.begin(); }
    horde.want = night.want;
    horde.called = night.called;
    horde.ahead = this.target;
    if (night.called) horde.from = [13, 28]; else horde.from = [20, 55];
    board?.update(dt);
  }

  /** The round last begun. */
  private fought = 0;

  private happens(beat: NightBeat): void {
    const { stage, sounds, horde, arms, crowd } = this, { player, hud, touchMode } = stage, { feet } = player, t = text.jakt;
    switch (beat.do) {
      case 'message': this.message(beat.id); break;
      case 'ring':
        for (let i = 0; i < 6; i++) window.setTimeout(() => sounds.play('ring', { x: feet.x + (Math.random() - 0.5) * 40, y: feet.y + 1, z: feet.z + (Math.random() - 0.5) * 40 }), i * 420);
        sounds.play('sting');
        crowd?.alarm(feet.x, feet.z, 300);
        break;
      case 'crowbar': arms.hasBar = true; this.me.play('pick', false, 1.6); sounds.play('clang'); hud.say(touchMode ? t.barTouch : t.bar, 9); break;
      case 'gun': arms.gun.give(8); hud.say(touchMode ? t.gunTouch : t.gun, 9); break;
      case 'shots': if (arms.gun.owned) { arms.gun.give(beat.n); hud.say(t.shots.replace('{n}', String(beat.n)), 4); } break;
      case 'checkpoint': this.checkpoint = { at: [feet.x, feet.z], yaw: player.yaw }; this.body.health = Math.max(this.body.health, 70); this.save(); break;
      case 'wave': sounds.play('sting'); break;
      case 'open': this.board?.unlock(); sounds.play('glass'); break;
      case 'silence': horde?.fall(); sounds.play('crash'); this.landed(0.2); try { localStorage.removeItem(SAVED); } catch { /* Nothing kept. */ } break;
      case 'phone': void this.answer(); break;
      case 'round': {
        const best = beat.n > this.record;
        if (best) { this.record = beat.n; try { localStorage.setItem(BEST, String(beat.n)); } catch { /* This time only. */ } }
        if (this.tasks.round()) this.rewarded();
        this.body.health = 100;
        hud.say((best ? t.record : t.round).replace('{n}', String(beat.n)), 6);
        break;
      }
    }
  }

  private save(): void {
    const at = { first: 0, brunn: 0, station: 1, wave: 2, strike: 2 }[this.night!.act as string];
    if (at !== undefined) try { localStorage.setItem(SAVED, `${at}${this.ally ? 'm' : ''}`); } catch { /* This time only. */ }
  }

  /** It is over, and then one's own phone rings. */
  private async answer(): Promise<void> {
    const t = text.jakt;
    for (let i = 0; i < 3; i++) window.setTimeout(() => this.sounds.play('ring'), i * 900);
    this.finale = await this.ask(t.ringTitle, t.ringText, [t.answer, t.ignore]);
    const { title, text: body } = t.ends[this.finale], n = await this.ask(title, this.score.results.length ? `${body}\n${t.graded.replace('{g}', this.score.results.map((r) => r.grade).join(' '))}` : body, [t.again, t.freePlay, t.walkOn]);
    if (n === 0) this.restart();
    else if (n === 1) { this.score.clear(); this.night!.free(); this.stage.hud.say(t.freeOn, 6); }
    else this.dawn();
  }

  /** The city as it was. */
  private dawn(): void {
    this.night = null;
    this.about = false;
    this.horde?.clear();
    this.traffic.most = this.stage.touchMode ? 5 : 10;
    if (this.crowd) this.crowd.most = this.stage.touchMode ? 3 : 9;
  }

  /** Killed too often: someone else is sent, unless one tries again. */
  private async lost(): Promise<void> {
    const t = text.jakt;
    if ((await this.ask(t.loseTitle, t.loseText, [t.retry, t.again])) === 0) this.story.retry();
    else this.restart();
  }

  /** From the start, on the station's square. */
  restart(): void {
    this.story = new Story();
    this.dawn();
    this.ending = this.finale = null;
    this.ally = false;
    this.board?.remove();
    this.board = this.hall = null;
    if (this.stage.world.under) this.stage.world.under = false;
    this.caught = 0;
    this.hunter = new Hunter(Math.random, (from, near, far) => this.ground.somewhere(from[0], from[1], near, far, Math.random));
    this.marks.clear();
    this.getOut();
    this.wanted.clear();
    this.crowd?.clear();
    this.horde?.clear();
    this.habits.clear();
    this.taught.clear();
    this.score.clear();
    this.tasks.clear();
    this.phones = this.fought = 0;
    this.aid = new Aid();
    this.below = new Aid(HALL);
    this.arms.hasBar = false;
    this.arms.gun.owned = false;
    this.arms.gun.loaded = this.arms.gun.spare = 0;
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
    if (this.night) { this.shows(this.night); return; }
    const hunted = this.about && !over(story) && (hunter.mood === 'chase' || hunter.mood === 'search');
    const far = this.about ? mira.distance(feet) : Infinity;
    const fear = hunted ? Math.max(0, 1 - far / 55) * (hunter.mood === 'chase' ? 1 : 0.7) : this.about && !over(story) ? Math.max(0, 1 - far / 30) * 0.35 : 0;
    this.sounds.fear += (fear - this.sounds.fear) * 0.05;
    panel.setEye(hunted && !body.down ? (this.seen ? 'seen' : 'hidden') : null);
    panel.setGun(this.arms.gun.owned ? { loaded: this.arms.gun.loaded, spare: this.arms.gun.spare, loading: this.arms.gun.loading > 0, aim: this.arms.aiming, spread: this.arms.gun.spread } : null);
    const { target } = story, t = text.jakt;
    const m = target ? String(Math.round(Math.hypot(target[0] - feet.x, target[1] - feet.z) / 5) * 5) : '';
    panel.setGoal(hunted ? t.goalHide : story.chapter === 'fetch' ? t.goalFetch.replace('{m}', m) : target ? (Number(m) < 90 ? t.goalLabel : t.goalGo).replace('{m}', m) : story.chapter === 'done' ? t.goalFree : '');
  }

  /** The same, for all that comes after. */
  private shows(night: Night): void {
    const { panel, horde, arms, sounds, stage } = this, { feet } = stage.player, t = text.jakt, to = this.target;
    let near = Infinity;
    for (const d of horde?.up ?? []) near = Math.min(near, d.distance(feet));
    const fear = this.hands.size ? 1 : Math.max(0, 1 - near / 13) * 0.8;
    sounds.fear += (fear * 0.8 - sounds.fear) * 0.05;
    sounds.fight = night.called ? 1 : near < 16 ? 0.75 : night.act === 'quiet' ? 0 : 0.2;
    this.fear = fear;
    panel.setEye(null);
    const { gun } = arms;
    panel.setGun(gun.owned ? { loaded: gun.loaded, spare: gun.spare, loading: gun.loading > 0, aim: arms.aiming, spread: gun.spread } : null);
    const m = to ? String(Math.round(Math.hypot(to[0] - feet.x, to[1] - feet.z) / 5) * 5) : '', n = String(night.left ?? 0), w = String(night.wave);
    const goal = { call: t.goalCall, first: t.goalFirst, brunn: t.goalBrunn, station: t.goalStation, wave: t.goalWave, strike: t.goalStrike, quiet: t.goalQuiet, answer: '', over: '', free: t.goalRound, rest: t.goalRest.replace('{w}', String(night.wave + 1)) }[night.act];
    panel.setGoal(goal.replace('{m}', m).replace('{n}', n).replace('{w}', w).replace('{r}', String(this.record)));
  }

  /** Health, breath, and the scooter's burst, with how to use it until that is known. */
  private meters(): void {
    const { turbo, stage, panel } = this, scooter = stage.rider.scooter !== null;
    panel.feel(Math.min(1, Math.max(0, (45 - this.body.health) / 45)), this.night ? this.fear * 0.4 : this.sounds.fear * 0.55);
    panel.setLife(this.body.health, this.breath);
    if (turbo.on && !this.bursting) { this.bursts++; try { localStorage.setItem(BURSTS, String(this.bursts)); } catch { /* This time only. */ } }
    this.bursting = turbo.on;
    const hint = scooter && !turbo.on && turbo.charge > 0.98 && this.bursts < LEARNT ? (stage.touchMode ? text.jakt.turboHintTouch : text.jakt.turboHint.replace('{key}', keyName(settings.key('run')))) : null;
    panel.setTurbo(scooter ? turbo.charge : null, turbo.on, hint);
  }
  private fear = 0;

  /** On one's feet again where one lies. */
  private stand(): void {
    const { player } = this.stage, h = this.body.down!.middleOfHips;
    const near = this.floor.nearest(h.x, h.z, 7, OPEN), c = near < 0 ? this.floor.nearest(h.x, h.z, 7) : near, [x, z] = c < 0 ? this.checkpoint.at : this.floor.at(c);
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
      this.panel.setDead(null);
      this.body.rise(0.01, () => this.put(at[0], at[1], yaw));
      if (this.night) {
        this.body.health = 100;
        this.me.blood.value = this.marks.bloody ? 0.12 : 0;
        this.horde?.clear();
        this.night.died();
        this.score.died();
        this.whole = 100;
        this.habits.clear();
        // Never quite without.
        const { gun } = this.arms;
        if (gun.owned && gun.loaded + gun.spare < 4) gun.give(4 - gun.loaded - gun.spare);
        hud.say(text.jakt.again2, 6);
        return;
      }
      this.body.health = 75;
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
