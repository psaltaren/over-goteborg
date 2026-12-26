// "Sista leveransen": the hunt through the rainy city, behind `?jakt`. Everything it needs is loaded with it, so the
// game without it is as it was. This holds its parts together: the player's own figure and body, what lies on the
// ground, and (as they come) the hunter, the story and the traffic.

import { Group, Matrix4, MeshBasicMaterial, Quaternion, Vector3, type Mesh, type Scene } from 'three';
import { chosenLang } from '../../../lang';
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
import { Actor, type Around, OUT } from './actor';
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
import { Diary, player as tester, post } from './diary';
import { working, type Key } from './keys';
import { BACK, DEEDS, DULL, ENDS, endOf, kept, seen, told, type Tale } from './deeds';
import { CAR_AT, Night, STATION, type NightBeat, type Note } from './night';
import type { V3 } from './impact';
import type { Solid } from './ragdoll';
import { TAKES, type Punch } from './fists';
import { apart, BLOW, BUMP, Fighter, GRIT, Grip, TACKLE, type Bodied } from './fight';
import { Hunter, noiseOf } from './hunter';
import { reach, turnWorld } from './limb';
import { Marks, type Follower } from './marks';
import { Music } from './music';
import { Ground, OPEN, SHUT, type WalkFile } from './nav';
import { Panel } from './panel';
import { dressed, people, type Person } from './person';
import { mixOf, type Kind } from './kinds';
import { better, Score, type Grade, type Leg } from './score';
import { HuntSounds } from './sounds';
import { THIRD, WORTH, type Blow as Stroke } from './swing';
import { Lamps } from './cast';
import { Church } from './church';
import { DOOR, Story, type Beat, type Message } from './story';
import { bag, handset, kit, parcel, uniform } from './things';
import { Car, CAR, Driving, Streets, Traffic, STRETCH, type Soul, type World } from './traffic';
import { answers, BATON, Cuffs } from './police';
import { Voices } from './voices';
import { Wanted, Witness, type Crime } from './wanted';
import { TRACKS } from './wear';
import { Tasks, TASKS } from './tasks';
import walkUrl from './walk.json?url';
import waterUrl from './water.json?url';

export interface Stage {
  root: HTMLElement; scene: Scene; physics: Physics; player: Player; hud: Hud; rider: Rider;
  /** The openings in the station hall's floor; none before it opens. */
  wells: Array<{ x0: number; x1: number; z0: number; z1: number }>;
  lights: LightMap; world: CityWorld; trams: Trams | null; touchMode: boolean; debug: boolean;
  /** How much it rains, 0 to 1. */
  rain(much: number): void;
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
const UP = new Vector3(0, 1, 0);
const CHEER = 5;
/** How often the one in the raincoat catches a blow. */
const COAT = 0.65;
const SOUND = 'over-goteborg:jakt-ljud', KEYS = 'over-goteborg:jakt-kontroller';
/** A tram slower than this only makes one step aside, as in the city without the hunt. */
const DEADLY = 2.2;

/** Whoever tries it out (`&prov=2`, only with the dev server) has a place and ends of their own. */
const WHO = import.meta.env.DEV ? tester(location.search) : null, OWN = WHO ? `prov-${WHO}-` : '';
const SAVED = `over-goteborg:jakt-${OWN}etapp`, BEST = `over-goteborg:jakt-${OWN}rekord`, BURSTS = `over-goteborg:jakt-${OWN}turbo`, GRADES = `over-goteborg:jakt-${OWN}betyg`, SEEN = `over-goteborg:jakt-${OWN}slut`;
/** Seconds the picture stays with how it ended, before it is told. */
const OUTRO = 7.5;
/** So many phones fit in the pockets; thrown so fast, along and up. */
const POCKETS = 3, THROW = { fast: 12.5, up: 3.4 };
/** The burst has been used so often: how need not be said again. */
const LEARNT = 2;
/** How many cars drive about at once: with more they wait for each other at the roundabout before the station. */
const CARS = { phone: 7, desk: 14 };
/** Round someone's feet, for how near the water they may come. */
const EDGE: Pt[] = [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]];
/** A tram on board: so many times the timetable's pace. */
const HASTE = 2.4;
/** What a crash leaves whoever sits in the car, at the least. */
const SHAKEN = 25;
const SPOT = new Matrix4(), ASHORE = new Vector3();
const EYE = new Vector3(), CHEST = new Vector3(), AIM = new Vector3();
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
  /** Held by the police, and by which of them. */
  private cuffs: Cuffs | null = null;
  private officer: Actor | null = null;
  /** The word is on the screen, and the way on is being chosen. */
  private taking = false;
  private readonly witness = new Witness<Actor>();
  readonly voices = new Voices(`${import.meta.env.BASE_URL}audio/jakt/${chosenLang()}`, this.sounds.ears);
  /** The pistol has been missed once; and where one stood before it was taken. */
  private missed = false;
  private missing = 0;
  private unarmed: { at: Pt; yaw: number } | null = null;
  private readonly fends = new WeakMap<Actor, number>();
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
  /** Whether Mira fights beside one; and what was done with the parcel, which decides that and more. */
  ally = false;
  tale: Tale = { deed: 'left', heard: false };
  /** One's own telephone rings, and since when; then how it ended, and for how long that has been seen. */
  private ringing: number | null = null;
  outro: { t: number; end: number; at: Vector3; yaw: number; who: Actor | null } | null = null;
  private lifted = 0;
  /** Seconds until the parcel's telephone is back in the pocket; null when it is no one's. */
  private line: number | null = null;
  private readonly cell: Mesh = handset();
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
  get sealed(): boolean { return !!this.night && ['wave', 'strike', 'quiet'].includes(this.night.act); }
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
  private church!: Church;
  private lamps!: Lamps;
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
    this.sounds.ears.walled = (at) => this.walled(at);
    // The pause card under the story's own name.
    stage.root.querySelector('#pause-title')!.textContent = text.jakt.title;
    stage.hud.resumeButton.dataset.t = 'jakt.goOn';
    stage.hud.relabel();
    // The sound's own button, kept as it was left.
    const { soundButton } = stage.hud;
    this.panel.mute(() => soundButton.click());
    // The list of the keys in place of the ordinary game's line of them: on until put away, and kept as it was left.
    try { this.listing = (localStorage.getItem(KEYS) ?? (stage.touchMode ? 'off' : 'on')) === 'on'; } catch { /* As it comes. */ }
    stage.hud.toggleHelp = () => { this.listing = !this.listing; try { localStorage.setItem(KEYS, this.listing ? 'on' : 'off'); } catch { /* This time only. */ } this.keyed(); };
    this.panel.ask(() => stage.hud.toggleHelp());
    try { if (localStorage.getItem(SOUND) === 'off' && soundButton.getAttribute('aria-pressed') !== 'false') window.setTimeout(() => soundButton.click()); } catch { /* On. */ }
    // After the game itself has turned it.
    soundButton.addEventListener('click', () => window.setTimeout(() => this.kept()));
    window.setTimeout(() => this.kept(), 50);
    window.addEventListener('keyup', () => this.kept());
    this.kits = new Many(this.group, kit(), dressed(new MeshBasicMaterial({ vertexColors: true })), 24);
    try { this.bursts = Number(localStorage.getItem(BURSTS)) || 0; } catch { /* Said again. */ }
    const { feet, yaw } = stage.player;
    this.checkpoint = this.first = { at: [feet.x, feet.z], yaw };
  }

  get target(): Pt | null { const to = this.night ? this.night.target : this.story.target; return to === CAR_AT && this.patrolCar ? [this.patrolCar.x, this.patrolCar.z] : to; }

  /** The camera is this one's while the player lies there, or when pictures are taken. */
  get camera(): boolean { return this.body.down !== null || this.debugCam !== null || this.driving !== null || this.outro !== null || this.back2 > 0.02; }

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
    if (!stage.touchMode) this.me.shadow.add(sack);
    this.church = new Church(this.group, stage.lights);
    // Shadows as far off as they are seen, and fewer on a phone.
    this.lamps = stage.touchMode ? new Lamps(13, 2, (x, z) => stage.lights.lampAt(x, z)) : new Lamps(30, 12, (x, z) => stage.lights.lampAt(x, z));
    this.marks.lamp = (x, z) => (this.inside ? null : this.lamps.at(x, z, Math.hypot(x - stage.player.feet.x, z - stage.player.feet.z)));
    this.box.position.set(PICKUP[0], stage.rider.groundAt(...PICKUP), PICKUP[1]);
    this.group.add(this.box, this.cell);
    this.cell.visible = false;
    this.hunter = new Hunter(Math.random, (from, near, far) => this.ground.somewhere(from[0], from[1], near, far, Math.random));
    this.mira = new Actor(this.group, mira(), this.ground, this.marks, this.sounds, { height: (x, z) => stage.rider.groundAt(x, z), boxes: () => this.boxes() }, ...PICKUP);
    // Oilskin: the rain runs off it.
    this.mira.roofed = true;
    this.models = new CarModels(this.group, stage.touchMode ? 10 : 24, this.marks);
    this.traffic = new Traffic(new Streets(this.ground), stage.touchMode ? CARS.phone : CARS.desk);
    this.traffic.kerbs = stage.touchMode ? 3 : 8;
    // The others come as they are loaded: nobody waits for them.
    void people(['man1', 'kvinna1', 'man2', 'kvinna2', 'polis']).then((makers) => {
      const around: Around = { height: (x, z) => this.lies(x, z), boxes: () => this.boxes() };
      this.crowd = new Crowd({ group: this.group, ground: this.ground, marks: this.marks, sounds: this.sounds, around, visible: (x, z) => this.visible(x, z), light: (x, z) => stage.lights.levelAt(x, z), blow: (by) => this.hurtBy(by), rain: () => uniforms.uWet.value > 0.3, calls: (by) => this.calls(by) }, makers.slice(0, 4), () => uniform(makers[4]()), stage.touchMode ? 3 : 9);
      this.crowd.mark = (low, out = AIM) => this.me.bones.get(low ? 'spine_02' : 'head')!.getWorldPosition(out);
      this.crowd.over = (car, at) => this.rolled(car, at);
    });
    void people(stage.touchMode ? ['man1', 'kvinna1', 'man2'] : ['man1', 'kvinna1', 'man2', 'kvinna2']).then((makers) => {
      const around: Around = { height: (x, z) => (this.inside ? this.deep(x, z) : this.lies(x, z)), boxes: () => this.boxes() };
      this.horde = new Horde({ ran: (car, speed) => { this.sounds.play('hit', undefined, Math.min(1, Math.abs(speed) / 9)); car.wear.ran(speed); if (car === this.car && this.driving) { this.driving.speed *= 0.88; stage.player.lurch(0.35); } }, over: (car, at) => this.rolled(car, at), cried: () => this.stage.player.lurch(0.18), died: (d, how) => { if (this.tasks.died(how)) this.rewarded(); const at = d.doll?.middleOfHips ?? d.person.root.position; if (how !== 'canal') (this.inside ? this.below : this.aid).killed(at.x, at.z, this.body.health); }, group: this.group, ground: this.ground, marks: this.marks, sounds: this.sounds, around, visible: (x, z) => this.visible(x, z), light: (x, z) => (this.inside ? 1 : stage.lights.levelAt(x, z)), sees: (a) => this.sight(EYE.set(a.walker.x, a.y + (a.crawling ? 0.5 : 1.55), a.walker.z), CHEST.set(stage.player.feet.x, stage.player.feet.y + (this.sneaking ? 0.75 : 1.35), stage.player.feet.z)) > 0.98 }, makers, stage.touchMode ? 6 : 14);
      if (this.lab) this.practise();
    });
    this.arms = new Arms(this.group, { me: this.me, wall: (from, way, far) => this.wall(from, way, far) });
    this.mira.fighter = new Fighter(GRIT.mira);
    this.mira.person.pose = (dt) => this.warnPose(dt);
    this.me.pose = () => { this.guardPose(); if (!body0.down) this.arms.pose(); if (this.outro && !this.outro.who) this.lift(this.me); };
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
    if (stage.touchMode) this.panel.buttons([{ is: 'sneak', label: text.jakt.sneak, press: () => (this.sneaking = !this.sneaking) }, { is: 'strike', label: text.jakt.punch, press: () => { if (this.arms.aiming) this.shoot(); else this.attack(); }, release: () => this.arms.release() }, { is: 'aim', label: text.jakt.aim, press: () => (this.aimKey = !this.aimKey) }, { is: 'guard', label: text.jakt.guard, press: () => { this.guardFor = 1.3; } }, { is: 'toss', label: text.jakt.toss, press: () => this.toss() }], (dx, dy) => stage.player.look(dx * 1.7 * this.steady, dy * 1.7 * this.steady));
    let saved: number | null = null;
    try { const s = localStorage.getItem(SAVED); saved = s === null ? null : Number(s[0]); this.tale = told(s ?? ''); this.record = Number(localStorage.getItem(BEST)) || 0; } catch { /* From the start. */ }
    if (import.meta.env.DEV && WHO) this.diary = this.write(WHO, saved);
    const place = saved === null ? null : text.jakt.places[saved] ?? null;
    if (!stage.debug) this.panel.warn(place, (blood, on) => { this.marks.bloody = blood; stage.hud.resumeButton.click(); if (on && saved !== null) this.resume(saved, this.tale); });
    this.marks.bloody = this.panel.blood || stage.debug;
    return this;
  }

  /** What someone trying it out does, kept on this computer (`diary.ts`). */
  private write(who: string, from: number | null): Diary | null {
    // Nothing of it in a build.
    if (!import.meta.env.DEV) return null;
    const diary = new Diary(() => performance.now() / 1000, post(who));
    diary.begin({ at: new Date().toLocaleString('sv-SE').slice(0, 16), touch: this.stage.touchMode, size: `${innerWidth}x${innerHeight}`, build: __BUILD__, from });
    window.addEventListener('pagehide', () => diary.away());
    document.addEventListener('visibilitychange', () => { if (document.hidden) diary.away(); });
    return diary;
  }
  /** How much faster the city's clock goes: a tram one rides skips the timetable's slack, eased in and out. */
  haste = 1;
  private diary: Diary | null = null;
  /** Times the police have had one, for the diary. */
  private arrests = 0;
  private noted(): void {
    if (!import.meta.env.DEV) return;
    const { night, story, body, horde } = this, { feet } = this.stage.player;
    this.diary!.watch({
      stretch: night ? (night.act === 'wave' ? `wave ${night.wave}` : night.act) : story.chapter, x: feet.x, z: feet.z, health: body.health, dead: body.dead ? body.why : null,
      arrests: this.arrests, caught: this.caught, tale: night ? this.tale.deed : null, end: this.finale, kills: horde?.killed ?? 0, busy: this.panel.asking || !!this.outro || this.waking,
    });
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

  /** Whether a house stands between the ear and a sound: not what is thin, low, or the thing itself. */
  private walled(at: { x: number; y: number; z: number }): boolean {
    EYE.copy(this.stage.player.camera.position);
    return [0.7, 2.6].every((up) => { CHEST.set(at.x, at.y + up, at.z); const d = EYE.distanceTo(CHEST); return this.sight(EYE, CHEST) * d < d - 2.8; });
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
    this.me.fists.stop();
    this.aimKey = false;
    for (const d of this.hands) d.holding = false;
    this.hands.clear();
    this.body.strike(blow, player.camera, why);
  }

  /** Whether the arms are up. */
  get guarding(): boolean {
    return (this.guardKey || this.guardFor > 0) && !this.body.down && !this.body.rising && !this.driving && !this.stage.rider.scooter && !this.grip && !this.cuffs && !this.me.busy;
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
    const police = this.lawful(by);
    // Arms up help only against what comes from the front.
    const yaw = me.root.rotation.y, held = this.guarding && way.x * Math.sin(yaw) + way.z * Math.cos(yaw) < -0.2;
    if (held && police && this.upFor < PARRY.early) {
      // The baton met just as it falls: the way past one who is trained.
      by.stagger({ x: -way.x, z: -way.z }, PARRY.open, false);
      this.counter = PARRY.open;
      this.parries++;
      this.guardFor = 0;
      this.sounds.play('parry');
      this.landed(0.11);
      stage.player.lurch(0.25);
      return;
    }
    this.sounds.play('punch', undefined, held ? 0.5 : 1);
    body.hurt(held ? BLOW.guarded : police ? BATON : BLOW.damage, 'fist');
    const { punch } = by.person.fists, takes = TAKES[punch], x = way.x + way.z * takes.side, z = way.z - way.x * takes.side, d = Math.hypot(x, z) || 1;
    if (held && !body.dead) {
      // It is felt through the arms.
      for (const s of ['l', 'r'] as const) me.flex.knock(`lowerarm_${s}`, { x: feet.x, y: feet.y + 1.45, z: feet.z }, { x: way.x, y: 0, z: way.z }, 9);
      this.driven = { x: way.x * 0.8, z: way.z * 0.8 };
      return;
    }
    stage.rider.stepOff();
    if (body.health < 20) { by.fighter.calm(); this.strike({ x: way.x * 1.5, y: 0.4, z: way.z * 1.5, damage: 0, low: false }, 'fist'); return; }
    const at = me.bones.get(takes.part === 'head' ? 'head' : 'spine_02')!.getWorldPosition(new Vector3());
    me.flex.knock(takes.part, { x: at.x, y: at.y + 0.08, z: at.z }, { x: x / d, y: 0, z: z / d }, takes.push);
    me.face.feel('pain', 0.8);
    this.driven = { x: way.x * 1.7, z: way.z * 1.7 };
    stage.player.lurch(0.2);
    this.landed(0.045);
    this.bumped = 0.3;
    marks.spray(feet.x, feet.y + 1.5, feet.z, way, 16, 1.8);
    if (marks.bloody) me.blood.value = Math.min(0.6, me.blood.value + 0.05);
    if (takes.part === 'head') me.scars.struck(x / d, z / d, me.root.rotation.y, marks.bloody, police ? 0.6 : 0.35);
  }

  /** Carried back by a blow, m/s. */
  private driven = { x: 0, z: 0 };

  /** Nobody stands in anybody: pushed apart, and knocked about if it went fast. */
  private bodies(dt: number, away: boolean): void {
    const { player, rider } = this.stage, { feet } = player, { body, mira } = this;
    this.bumped = Math.max(0, this.bumped - dt);
    this.guardFor = Math.max(0, this.guardFor - dt);
    const { driven } = this;
    if (Math.hypot(driven.x, driven.z) > 0.05) {
      if (!away && !body.down && this.floor.open(feet.x + driven.x * dt, feet.z + driven.z * dt)) player.carry(CHEST.set(driven.x * dt, 0, driven.z * dt));
      this.driven = { x: driven.x * Math.exp(-dt * 6), z: driven.z * Math.exp(-dt * 6) };
    }
    const others: Actor[] = [...(this.crowd?.everyone() ?? []), ...(this.horde?.all ?? []), ...(this.about ? [mira] : [])].filter((a) => !a.doll);
    const spots = new Map<Bodied, Actor>();
    for (const a of others) spots.set({ x: a.walker.x, z: a.walker.z, firm: a === mira || this.lawful(a) ? 0.3 : 0 }, a);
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
    const n = Math.floor(Math.random() * list.length);
    this.stage.hud.say(`”${list[n]}”`, 2.5);
    this.speak('passer', n, a);
  }

  /** One who stands and looks on calls out. */
  private calls(by: Actor): void {
    if (this.minded > 0) return;
    this.minded = 3;
    const n = 1 + Math.floor(Math.random() * 3);
    this.stage.hud.say(`”${text.jakt.pushed[n]}”`, 2.5);
    this.speak('passer', n, by);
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
    if (this.cuffs) { this.wrench(); return; }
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
  /** Whom the fist is stepped into. */
  private closing: { at: Actor; went: number } | null = null;
  private close(dt: number): void {
    const { closing: c, stage } = this, { feet } = stage.player;
    if (!c) return;
    if (!this.me.fists.coming || c.at.doll) { this.closing = null; return; }
    const dx = c.at.walker.x - feet.x, dz = c.at.walker.z - feet.z, off = Math.hypot(dx, dz) || 1, go = Math.min(off - 0.74, dt * 4.5, 0.85 - c.went);
    if (go <= 0.001 || !this.floor.open(feet.x + (dx / off) * go, feet.z + (dz / off) * go)) return;
    c.went += go;
    stage.player.carry(CHEST.set((dx / off) * go, 0, (dz / off) * go));
  }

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

  /** Whoever comes at one with their fists up, near and about where one looks. */
  private rival(): Actor | null {
    const { feet, yaw } = this.stage.player;
    let best: Actor | null = null, least = 2.6;
    for (const a of this.crowd?.everyone() ?? []) {
      const dx = a.walker.x - feet.x, dz = a.walker.z - feet.z, d = Math.hypot(dx, dz) || 1;
      if (a.fighter.angry > 0 && !a.helpless && d < least && (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / d > 0) { best = a; least = d; }
    }
    return best;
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
  /** How much of a thumb's drag turns the view: less with the pistol up. */
  get steady(): number { return this.arms.aiming ? 0.5 : 1; }

  /**
   * On a phone the pistol is drawn a little toward whoever is nearly in the sight already, with nothing in between. Weaker
   * than the thumb, so that it never takes the aim away; nobody but the dead draws it.
   */
  private led(dt: number): void {
    const { player } = this.stage, from = this.rear.lengthSq() ? this.rear : player.camera.position;
    let turn = 0, tilt = 0, least = 0.16;
    for (const d of this.horde?.all ?? []) {
      if (d.dead) continue;
      const p = d.doll ? d.doll.points[4] : d.person.root.position, x = p.x - from.x, z = p.z - from.z, y = p.y + (d.doll ? 0 : d.crawling ? 0.35 : 1.25) - from.y, flat = Math.hypot(x, z);
      if (flat < 1.5 || flat > 28) continue;
      const by = Math.atan2(-x, -z) - player.yaw, a = Math.atan2(Math.sin(by), Math.cos(by)), b = Math.atan2(y, flat) - player.pitch, off = Math.hypot(a, b);
      if (off >= least) continue;
      const far = Math.hypot(flat, y), wall = this.wall(from, new Vector3(x / far, y / far, z / far), far);
      if (wall && wall.d < far - 0.6) continue;
      [turn, tilt, least] = [a, b, off];
    }
    const k = Math.min(1, dt * 4);
    player.yaw += turn * k;
    player.pitch += tilt * k;
  }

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
      if (other !== this.mira) this.crime(this.lawful(other) ? 'police' : 'ran over', other);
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
    if (!horde?.want && !this.lab && !hit) this.crime('shots');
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
    this.me.fists.stop();
    this.sounds.play('gasp');
  }

  parries = 0;

  /** While they have hold: what it costs, and the way out of it. */
  private struggle(dt: number, away: boolean): void {
    const { hands, holds, body, marks, me, stage } = this, { feet } = stage.player;
    for (const d of hands) if (!d.holding || !d.able || d.distance(feet) > 1.7) { d.holding = false; hands.delete(d); }
    if (away) { for (const d of hands) d.holding = false; hands.clear(); }
    if (!hands.size) { this.let(); return; }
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
    this.let();
    this.sounds.play('whoosh');
    this.breath = Math.max(this.breath, 0.5);
  }

  /** Nobody has hold of one any more, and the line that said so goes. */
  private let(): void { for (const line of [text.jakt.held, text.jakt.heldTouch]) this.stage.hud.clearCaption(line); }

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
    arms.aiming = this.aimKey && free && arms.gun.owned && !this.cuffs && !this.hands.size && !arms.busy;
    if (arms.aiming) {
      if (stage.touchMode) this.led(dt);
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
    } else if (free && this.squared <= 0 && !arms.hasBar && this.rival()) {
      // Hands up at whoever has theirs up.
      const { walker: w } = this.rival()!;
      this.me.fists.raise(0.4);
      this.square = Math.atan2(w.x - feet.x, w.z - feet.z);
      this.squared = 0.1;
    } else if (this.squared <= 0) this.square = null;
    if (this.recoil > 0) { const back = Math.min(this.recoil, dt * 0.12); player.pitch -= back; this.recoil -= back; }
    if (arms.gun.update(dt, dt > 0 ? player.stepped / dt : 0)) sounds.play('click');
    if (!free) arms.stop();
    const near = horde?.all.some((d) => !d.dead && d.distance(feet) < 7) ?? false;
    arms.alert = near && free;
    this.step(dt);
    this.close(dt);
    const did = arms.update(dt, horde, this.winded);
    // People feel the bar too, though nothing comes off them.
    if (did.began && !this.foe(1.7)) this.land(arms.swinging ?? 'left');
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
    if (this.cuffs) { this.wrench(); return; }
    if (this.grip) {
      // Wrenched from side to side: it goes through both of them.
      const yaw = this.me.root.rotation.y, side = (this.wrest = -this.wrest), { feet } = this.stage.player, w = this.mira.walker, way = { x: Math.cos(yaw) * side, y: 0, z: -Math.sin(yaw) * side };
      this.me.flex.knock('chest', { x: feet.x, y: feet.y + 1.35, z: feet.z }, way, 20);
      this.mira.person.flex.knock('chest', { x: w.x, y: this.mira.y + 1.3, z: w.z }, way, 13);
      this.grip.jerk(); this.sounds.play('whoosh', undefined, 0.6); return; }
    if (this.body.down || this.body.rising || this.stage.rider.scooter || this.driving || this.me.busy) return;
    const { me, crowd, mira, stage } = this, { feet, yaw, pitch } = stage.player, { fists } = me;
    if (!fists.open) return;
    const look = yaw + Math.PI, coat = this.about && !mira.helpless && mira.distance(feet) < 1.9 && (mira.walker.x - feet.x) * Math.sin(look) + (mira.walker.z - feet.z) * Math.cos(look) > 0;
    const foe = crowd?.before(feet.x, feet.z, look) ?? (coat ? mira : crowd?.before(feet.x, feet.z, me.root.rotation.y)) ?? null;
    const next = fists.next(), punch: Punch = pitch < -0.5 && next !== 'jab' ? 'body' : next;
    this.face(foe ? Math.atan2(foe.walker.x - feet.x, foe.walker.z - feet.z) : look);
    this.closing = foe ? { at: foe, went: 0 } : null;
    this.sounds.play('whoosh');
    fists.start(punch, foe ? () => foe.person.bones.get(punch === 'body' ? 'spine_02' : 'head')!.getWorldPosition(AIM) : null, (hit) => { if (hit && !this.body.down) this.land(); });
  }

  private held = 0;
  private wrest = 1;

  /** Where the fist is when the arm is out: whoever stands there gets it. */
  private land(blow: Stroke | 'punch' = 'punch'): void {
    const { feet } = this.stage.player, yaw = this.me.root.rotation.y;
    const { mira, hunter } = this, other = this.crowd?.before(feet.x, feet.z, yaw);
    if (other) {
      const police = this.lawful(other), way = { x: Math.sin(yaw), z: Math.cos(yaw) }, w = other.walker, countered = this.counter > 0;
      if (police) {
        const did = answers(blow, { open: other.reels > 0 || countered, behind: Math.sin(w.yaw) * way.x + Math.cos(w.yaw) * way.z > 0.35 });
        other.fighter.rouse();
        if (did) {
          // Turned aside, or stepped out of.
          if (did === 'turned') { this.sounds.play('clang', { x: w.x, y: other.y + 1.3, z: w.z }, 0.7); this.bumped = 0.45; this.stage.player.lurch(0.2); this.me.play('hit', false, 2); this.arms.stop(); }
          else { this.sounds.play('step', { x: w.x, y: other.y, z: w.z }); const x = w.x + way.x * 0.7, z = w.z + way.z * 0.7; if (this.ground.open(x, z)) { w.x = x; w.z = z; } }
          if (!this.beaten.has(other)) { this.beaten.add(other); this.crime('police', other); }
          return;
        }
      }
      this.sounds.play('punch');
      if (countered) this.counter = 0;
      // What comes out of a parry, or down from over the head, counts for two.
      if (countered || blow === 'over' || blow === 'leap') other.fighter.left = Math.max(1, other.fighter.left - 1);
      const fist = blow === 'punch' ? this.me.fists.punch : undefined, k = fist ? 1.3 : 2.6, head = other.person.bones.get('head')!.getWorldPosition(new Vector3());
      // By a fist they fold where they stand; nobody flies from one.
      if (other.fighter.struck(police ? 1 : 0.85)) other.strike({ x: way.x * k, y: fist ? 0.25 : 1.4, z: way.z * k, damage: 25, low: false }, OUT, fist ? head : undefined);
      else other.stagger(way, other.fighter.through ? 0 : police ? 0.9 : other.fighter.angry > 0 ? 0.28 : 0.5, true, fist);
      this.landed(fist === 'jab' ? 0.035 : 0.06);
      this.stage.player.lurch(fist === 'jab' ? 0.07 : 0.14);
      this.crowd?.stir(feet.x, feet.z, other);
      // One fight is one crime, however many blows it takes.
      if (!this.beaten.has(other)) { this.beaten.add(other); this.crime(police ? 'police' : 'hit', other); }
      return;
    }
    if (this.about && !mira.helpless && mira.distance(feet) < 1.9) {
      const ahead = ((mira.walker.x - feet.x) * Math.sin(yaw) + (mira.walker.z - feet.z) * Math.cos(yaw)) / Math.max(0.1, mira.distance(feet));
      if (ahead > 0.3) {
        const way = { x: Math.sin(yaw), z: Math.cos(yaw) }, w = mira.walker;
        // Has got through a night of this before: most blows are caught, the rest drive them back, and none fells them.
        if (mira.reels <= 0 && Math.random() < COAT) {
          this.sounds.play('step', { x: w.x, y: mira.y, z: w.z });
          mira.person.fists.cover(0.5);
          const x = w.x + way.x * 0.8, z = w.z + way.z * 0.8;
          if (this.ground.open(x, z)) { w.x = x; w.z = z; }
        } else {
          this.sounds.play('punch');
          const spent = mira.fighter.struck(0);
          if (spent) mira.fighter.left = GRIT.mira;
          mira.stagger(way, spent ? 1.8 : 0.9, true, blow === 'punch' ? this.me.fists.punch : undefined);
          this.landed(0.05);
          hunter.reel(spent ? 5 : 3.2);
        }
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
      me.cast(dt, this.marks.lamp(h.x, h.z), Math.min(h.y, this.stage.rider.groundAt(h.x, h.z)));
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
    me.scars.update(dt, this.inside ? 0 : uniforms.uWet.value);
    // Hurt badly enough one drags a leg, whatever it was that did it.
    if (body.health < 40) me.scars.lame((40 - body.health) / 40 * 0.6);
    me.face.mood = body.health < 35 ? 'pain' : this.grip || this.cuffs || body.health < 65 ? 'worried' : 'calm';
    if (this.crowd) this.crowd.gore = me.blood.value;
    // Backing off with the face to it, the feet go backwards too.
    const mx = at.x - this.was.x, mz = at.z - this.was.z, ahead = mx * Math.sin(this.facing) + mz * Math.cos(this.facing);
    me.update(dt, this.square !== null && ahead < -0.35 * Math.hypot(mx, mz) ? -at.speed : at.speed);
    this.shade.set(at.x, at.y, at.z, 0.42, 0.42, 0, me.root.visible ? 0.6 : 0);
    if (me.root.visible) me.cast(dt, this.marks.lamp(at.x, at.z), at.y);
    body.walk(dt, Math.min(1, Math.hypot(at.x - this.was.x, at.z - this.was.z)));
    this.was.set(at.x, at.y, at.z);
  }

  private facing = 0;
  /** What the one in the raincoat looks at. */
  private readonly lookedAt = new Vector3();
  private wasSquare = false;

  /** Seconds in which a tram that has hit the player's car is still the same blow. */
  private rammed = 0;
  /** A tram is about to run into the player, or has: whether the hunt deals with it. */
  tram({ tram, section }: { tram: DrawnTram; section: Footprint }): boolean {
    const v = tram.state.speed, fast = Math.abs(v);
    if (this.body.down || this.waking) return true;
    if (fast < DEADLY) return false;
    const { x, z } = this.stage.player.feet;
    if (this.car && this.driving) {
      // The car is shoved off the rails, and takes the blow once.
      const across = (x - section.x) * -section.dz + (z - section.z) * section.dx, out = section.hw + 1.15 - Math.abs(across), way = Math.sign(across) || 1;
      if (inFootprint(section, x, z, 1.15)) {
        if (this.rammed <= 0) this.crashed(this.car, Math.max(8, fast));
        this.rammed = 1.5;
        this.driving.speed *= 0.5;
        this.stage.player.carry(ASHORE.set(-section.dz * way * Math.min(0.4, out), 0, section.dx * way * Math.min(0.4, out)));
      }
      return true;
    }
    if (inFootprint(section, x, z, 0.32)) this.strike(blowOf(section, v, x, z, false));
    return true;
  }

  /** Something done that is against the law: an officer who sees it tells at once, anyone else has to ring first. */
  private crime(what: Crime, to: Actor | null = null): void {
    const { crowd, wanted, witness } = this, { feet } = this.stage.player;
    // At night there is nobody left to ring, and nobody to answer but the police themselves.
    if (!crowd || (this.night && what !== 'police' && what !== 'escape') || !wanted.fresh(what)) return;
    if (what === 'escape' || crowd.police.some((a) => a !== to && !a.helpless && this.sees(a)) || (to && crowd.police.includes(to) && !to.helpless)) { this.report(what); return; }
    // The nearest who saw it, or heard the shot; the one it was done to as well, if they can still stand.
    let who: Actor | null = null, best = what === 'shots' ? 40 : 26;
    for (const { actor: a } of crowd.minds) {
      const far = a.distance(feet), w = a.walker;
      if (far >= best || a.helpless || a.fighter.angry > 0) continue;
      if (what !== 'shots' && a !== to && this.sight(EYE.set(w.x, a.y + 1.6, w.z), CHEST.set(feet.x, feet.y + 1.35, feet.z)) < 0.98) continue;
      best = far;
      who = a;
    }
    witness.tell(who, what);
  }

  private report(...what: Crime[]): void {
    const first = this.wanted.stars === 0;
    if (this.crowd) this.crowd.last = [this.stage.player.feet.x, this.stage.player.feet.z];
    if (!this.wanted.report(...what)) return;
    this.siren();
    if (first && !this.night) this.story.remark('stars');
  }

  /** From where they come: the nearest of them, or some street a bit away. */
  private siren(): void {
    const { feet } = this.stage.player, near = [...(this.crowd?.police ?? [])].sort((a, b) => a.distance(feet) - b.distance(feet))[0];
    const [x, z] = near ? [near.walker.x, near.walker.z] : this.ground.somewhere(feet.x, feet.z, 45, 85, Math.random) ?? [feet.x, feet.z - 50];
    this.sounds.play('siren', { x, y: feet.y + 2, z });
  }

  /** The phone to the ear. */
  private rings(a: Actor): void {
    this.crowd!.caller = a;
  }

  /** Someone rings the police: until they are through it can be stopped, by knocking them down or by going right up to them. */
  private reported(dt: number, away: boolean): void {
    const { witness, crowd, panel, stage } = this, { who } = witness, { feet, camera } = stage.player;
    if (!who) return;
    const there = crowd!.minds.some((m) => m.actor === who), far = who.distance(feet);
    // Nobody rings with the one they ring about beside them: some way off first.
    if (!witness.time && far < 4.5 && there && !who.helpless && who.reels <= 0 && who.fighter.angry <= 0) { crowd!.alarm(feet.x, feet.z, far + 0.5); return; }
    if (!witness.time) this.rings(who);
    const told = witness.update(dt, there && !who.helpless && who.reels <= 0 && who.fighter.angry <= 0 && (away || far > 1.7), !away && far < 5);
    if (told) {
      who.person.pose = null;
      crowd!.caller = null;
      panel.setCall(null);
      if (told.length) this.report(...told);
      else if (there) { if (!who.helpless) crowd!.alarm(who.walker.x, who.walker.z, 1); stage.hud.say(text.jakt.callStopped, 3); }
      return;
    }
    const at = who.person.bones.get('head')!.getWorldPosition(EYE);
    at.y += 0.42;
    at.project(camera);
    // Behind one it is shown at the edge it is nearest to.
    const back = at.z > 1, x = (back ? -Math.sign(at.x || 1) * 2 : at.x) * 50 + 50, y = back ? 62 : 50 - at.y * 50;
    panel.setCall({ x: Math.max(14, Math.min(86, x)), y: Math.max(16, Math.min(80, y)) }, witness.done);
  }

  /** What comes for an officer and has to be seen to first. */
  private foeOf(a: Actor): Actor | null {
    let foe: Dead | null = null, best = 3.4;
    for (const d of this.horde?.up ?? []) { const off = Math.hypot(d.walker.x - a.walker.x, d.walker.z - a.walker.z); if (off < best && !d.doll) { best = off; foe = d; } }
    return foe;
  }

  /** Someone else's blow at one of them: it counts when it gets there. */
  private beat(by: Actor, foe: Dead, punch: Punch, way: V3, force: number, push: number): void {
    const head = () => foe.person.bones.get('head')!.getWorldPosition(AIM);
    by.person.fists.start(punch, head, (hit) => {
      if (!hit || foe.dead || !this.horde) return;
      const { x, y, z } = head();
      this.horde.strike(foe, 'head', [x, y + 0.07, z], way, force, push, 'light');
      this.sounds.play('punch', { x, y, z });
    });
  }

  private fend(dt: number, a: Actor, foe: Actor): void {
    const next = (this.fends.get(a) ?? 0.3) - dt, w = a.walker, dx = foe.walker.x - w.x, dz = foe.walker.z - w.z, d = Math.hypot(dx, dz) || 1;
    if (next > 0 || d > 1.45) { this.fends.set(a, Math.max(0, next)); return; }
    this.fends.set(a, 1.1);
    this.beat(a, foe as Dead, 'baton', [dx / d, 0, dz / d], 44, 40);
  }

  /** A hand round the arm, and it knows what it is doing. */
  private cuff(by: Actor): void {
    const { stage } = this;
    stage.rider.stepOff();
    this.getOut();
    this.arms.stop();
    this.cuffs = new Cuffs();
    this.me.fists.stop();
    by.person.fists.stop();
    this.officer = by;
    by.fighter.calm();
    // The free hand round the upper arm.
    const { bones } = by.person, elbow = this.me.bones.get('lowerarm_l')!, other = this.me.bones.get('lowerarm_r')!, a = new Vector3(), b = new Vector3();
    by.person.pose = () => {
      const hand = bones.get('hand_l')!.getWorldPosition(new Vector3());
      elbow.getWorldPosition(a); other.getWorldPosition(b);
      const near = hand.distanceTo(a) < hand.distanceTo(b) ? a : b;
      near.y += 0.06;
      reach(bones.get('upperarm_l')!, bones.get('lowerarm_l')!, bones.get('hand_l')!, near);
    };
    stage.player.resetInput();
    this.sounds.play('gasp');
    this.sounds.play('cuffs', undefined, 0.5);
    this.me.play('hit', false, 1.5);
    this.speak('cop', 2, by);
  }

  /** Whether another of them has hold as well. */
  private get both2(): boolean { return this.crowd!.police.some((a) => a !== this.officer && !a.helpless && a.reels <= 0 && a.distance(this.stage.player.feet) < 2.4); }

  private wrench(): void {
    this.cuffs!.jerk(this.both2, this.breath < 0.08);
    this.breath = Math.max(0, this.breath - 0.03);
    this.me.play('hit', false, 2.4);
    this.sounds.play('whoosh', undefined, 0.6);
    this.officer!.push({ x: Math.sin(this.me.root.rotation.y), z: Math.cos(this.me.root.rotation.y) }, 10);
  }

  private cuffed(dt: number, away: boolean): void {
    const { cuffs, officer, panel, stage } = this, { feet } = stage.player;
    if (!cuffs || !officer) { panel.setHeld(null); return; }
    const free = () => this.letGo();
    if (away || this.body.down || this.waking) { free(); return; }
    // Knocked down, or something else has come for them: a phone thrown in the right place does it.
    if (officer.helpless || officer.reels > 0 || officer.distance(feet) > 2.4 || !this.crowd!.police.includes(officer) || this.foeOf(officer)) { free(); this.bumped = 0; stage.hud.say(text.jakt.copBusy, 4); return; }
    const two = this.both2, end = cuffs.update(dt, two);
    panel.setHeld(cuffs.hold, two, stage.touchMode ? text.jakt.punch : keyName(settings.key('punch')));
    if (!end) return;
    free();
    if (end === 'lost') { void this.taken(); return; }
    const w = officer.walker, off = Math.hypot(w.x - feet.x, w.z - feet.z) || 1;
    officer.stagger({ x: (w.x - feet.x) / off, z: (w.z - feet.z) / off }, 1.9, false);
    officer.fighter.rouse(5);
    for (const a of this.crowd!.police) if (a !== officer && a.distance(feet) < 2.4) a.reels = Math.max(a.reels, 1.2);
    this.sounds.play('whoosh');
    this.breath = Math.max(this.breath, 0.5);
    stage.hud.say(text.jakt.loose, 3);
    this.crime('escape');
  }

  /** The police have one: the word, what it costs, and then the stretch from its beginning. */
  private async taken(): Promise<void> {
    if (this.taking) return;
    const { panel, stage, arms, body, night } = this, t = text.jakt, gun = arms.gun.owned, phones = this.phones > 0;
    this.taking = this.waking = true;
    stage.player.enabled = false;
    stage.player.resetInput();
    this.sounds.play('cuffs');
    this.wanted.clear();
    this.quiet();
    panel.setTaken(true);
    this.message('taken');
    await new Promise((r) => setTimeout(r, stage.debug ? 300 : 1500));
    panel.setTaken(false);
    await this.ask(t.takenTitle, [t.takenText, gun && phones ? t.takenLost : gun ? t.takenGun : phones ? t.takenPhones : ''].filter(Boolean).join('\n'), [t.retry]);
    await this.dark(() => {
      arms.gun.owned = false;
      arms.gun.loaded = arms.gun.spare = this.phones = 0;
      this.crowd?.clear();
      this.horde?.clear();
      this.habits.clear();
      this.score.arrest();
      this.arrests++;
      // The pistol lies in their car again, and one stands where one set out to fetch it.
      const again = night?.taken() ?? false, home = !night && this.story.chapter === 'done';
      if (again) {
        const c = this.ground.somewhere(CAR_AT[0], CAR_AT[1], 45, 80, Math.random);
        this.checkpoint = this.unarmed ?? { at: c ?? this.checkpoint.at, yaw: this.checkpoint.yaw };
        this.save();
      }
      const { at, yaw } = home ? this.first : this.checkpoint;
      if (body.down) body.rise(0.01, () => this.put(at[0], at[1], yaw));
      else this.put(at[0], at[1], yaw);
      body.health = Math.max(body.health, 75);
      if (this.about && !night) { this.behind(55, 95); this.hunter.reel(6); }
      else if (this.about) this.beside(3, 6);
      stage.hud.say(again ? t.arrestedGun : home ? t.arrestedFree : t.arrested, 7);
    });
    this.taking = false;
  }

  /** Nobody rings any more. */
  private quiet(): void {
    if (this.witness.who) this.witness.who.person.pose = null;
    this.witness.clear();
    if (this.crowd) this.crowd.caller = null;
    this.panel.setCall(null);
    this.letGo();
  }

  private letGo(): void {
    if (this.officer) this.officer.person.pose = null;
    this.cuffs = this.officer = null;
    this.panel.setHeld(null);
  }

  /** Whether someone is of the police: nobody is before they are loaded. */
  private lawful(a: Actor): boolean { return this.crowd?.police.includes(a) ?? false; }

  /** One of several things someone in the street may say, from where they stand. */
  private speak(who: 'shout' | 'cop' | 'passer', n: number, by: Actor): void { by.person.face.say(1.2); this.voices.say(`${who}${n}`, { x: by.walker.x, y: by.y + 1.6, z: by.walker.z }); }

  get offer(): string | null {
    if (this.body.down || this.waking) return null;
    if (this.driving) return this.car?.wear.dead ? text.jakt.wreck : text.jakt.carOff;
    if (this.gunHere) return text.jakt.takeGun;
    if (this.miraHere) return text.jakt.freeMira;
    if (this.ringing !== null) return text.jakt.answer;
    return this.near && !this.stage.rider.scooter ? text.jakt.car : null;
  }

  use(): boolean {
    if (this.driving) { this.getOut(); return true; }
    if (this.gunHere) { this.me.play('pick', false, 1.3); this.sounds.play('load'); this.night!.armedWith().forEach((b) => this.happens(b)); return true; }
    if (this.miraHere) { this.free(); return true; }
    if (this.ringing !== null && !this.body.down && !this.waking) { this.finish(true); return true; }
    const car = this.near, { player } = this.stage;
    if (!car || this.stage.rider.scooter || this.body.down || this.waking) return false;
    // Whoever drove it is thrown out, and does not take it well.
    if (!car.parked && !this.night) this.crime('theft');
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

  /** Nobody gets into the canal, whatever they jump off or drive, nor in between the houses, where nobody can follow: along the edge, or back to where they last stood right. */
  private ashore(): void {
    const { player } = this.stage, { feet } = player, { ground, dry } = this;
    // Not over the railing either, to stand on the edge.
    const edge = (x: number, z: number) => EDGE.some(([a, b]) => ground.wet(x + a, z + b)) || ground.astray(x, z);
    if (edge(feet.x, feet.z)) {
      const near = dry && Math.hypot(feet.x - dry[0], feet.z - dry[1]) < 3 ? dry : null;
      const c = near || !(ground.wet(feet.x, feet.z) || ground.astray(feet.x, feet.z)) ? -1 : ground.nearest(feet.x, feet.z, 12);
      if (!near && c < 0) { this.dry = [feet.x, feet.z]; return; }
      const to = near ? [[feet.x, near[1]], [near[0], feet.z], near].find(([x, z]) => !edge(x, z)) ?? near : ground.at(c);
      if (this.driving) this.driving.met(0);
      player.carry(ASHORE.set(to[0] - feet.x, 0, to[1] - feet.z));
    }
    this.dry = [feet.x, feet.z];
  }
  private dry: Pt | null = null;
  /** The ground under those who walk and fall; by the water it is the quay, not the top of its railing. */
  private lies(x: number, z: number): number { const y = this.stage.rider.groundAt(x, z); return y > STREET_Y + 0.2 && EDGE.some(([a, b]) => this.ground.wet(x + a * 2.5, z + b * 2.5)) ? STREET_Y : y; }

  /** The cars, those who walk, and the police. */
  private street(dt: number, now: { aboard: boolean; under: boolean; daylight: number }): void {
    const { stage, traffic, crowd, body, wanted, out, story } = this, { player, trams, rider } = stage, { feet } = player;
    const away = now.under || now.aboard;
    Object.assign(out, { x: feet.x, z: feet.z });
    out.souls.length = out.trams.length = 0;
    if (!away && !this.driving) out.souls.push({ x: feet.x, z: feet.z, seen: this.sneaking ? 0 : stage.lights.levelAt(feet.x, feet.z) } satisfies Soul);
    if (this.about) out.souls.push({ x: this.mira.walker.x, z: this.mira.walker.z, seen: 0 });
    crowd?.souls(out.souls);
    for (const t of trams?.drawn ?? []) if (t.distance < 260) out.trams.push({ sections: t.sections, speed: t.state.speed, way: trams!.ahead(t, 12, STRETCH) });
    this.rammed = Math.max(0, this.rammed - dt);
    if (this.car && this.driving) this.wheel(this.car, this.driving);
    if (this.night) {
      // Whoever drove has run: the cars stand where they were left.
      traffic.most = stage.touchMode ? 5 : 10;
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
    if (crowd) {
      for (const a of crowd.update(dt, feet, traffic.cars, this.car, out.trams, now.under)) { this.car?.wear.ran(this.driving?.speed ?? 0); this.crime(crowd.police.includes(a) ? 'police' : 'ran over'); }
      const slow = !this.driving || Math.abs(this.driving.speed) < 2.5;
      // One who lies there is no trouble to take.
      const held = slow && !away && !body.dead && (!body.down || body.still) && !body.rising && !this.waking && !this.cuffs && !this.hands.size && !this.grip;
      const { seen, by } = crowd.patrol(dt, story.chapter === 'label' || story.chapter === 'lost' ? 0 : wanted.stars, feet, { sees: (a) => !away && this.sees(a), foe: (a) => this.foeOf(a), fend: (a, foe) => this.fend(dt, a, foe), held, hidden: now.under, holder: this.officer });
      wanted.update(dt, seen);
      this.reported(dt, away);
      if (by && wanted.stars) { if (body.down) { if (body.still) void this.taken(); } else this.cuff(by); }
      this.cuffed(dt, away);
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
    if (crash > 2.5) this.crashed(car, crash);
  }

  /** The car takes it. Whoever sits in it is shaken, and no crash kills them: belt and airbag. */
  private crashed(car: Car, crash: number): void {
    car.wear.crash(crash);
    this.sounds.play('crash', undefined, Math.min(1, crash / 9));
    this.stage.player.lurch(Math.min(1, crash / 12));
    if (crash > 7) this.sounds.play('glass');
    const { health } = this.body, much = Math.min((crash - 9) * 1.2, health - SHAKEN);
    if (much > 0) this.body.hurt(much, 'crash');
  }

  /** Behind the car, as far as the walls let it. */
  /** Close behind the right shoulder while one aims, and nearer than usual in a fight. */
  private drawn = 0;
  private shoulder(real: number): void {
    const { player, physics } = this.stage, { camera, feet } = player;
    this.back2 += ((this.arms.aiming ? 1 : 0) - this.back2) * (1 - Math.exp(-real * 13));
    // The street draws in round the one who stands there.
    this.drawn += ((this.hold2 > 0 ? 1 : 0) - this.drawn) * (1 - Math.exp(-real * 2.2));
    const fov = settings.value.fov - this.back2 * 17 - this.drawn * 13;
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
    if (this.ringing !== null && !this.inside && !this.waking) this.finish(false);
    uniforms.uIndoor.value += ((this.inside ? 1 : 0) - uniforms.uIndoor.value) * Math.min(1, real * 3);
    this.sunken = now.under;
    const here = { aboard: now.aboard, under: now.under && !this.inside };
    if (import.meta.env.DEV && this.diary) this.noted();
    if (!now.under && !now.aboard) this.ashore();
    this.haste = now.aboard ? Math.min(HASTE, this.haste + dt * 0.9) : Math.max(1, this.haste - dt * 3);
    this.stop = Math.max(0, this.stop - real);
    this.hold2 = Math.max(0, this.hold2 - real);
    this.tempo = body.tempo * (this.stop > 0 ? 0.06 : 1);
    this.clock = now.clock;
    const running = player.stepped > 0 && player.running && !this.sneaking;
    this.breath = Math.max(0, Math.min(1, this.breath + (running ? -dt / BREATH.out : dt / BREATH.back)));
    if (this.breath === 0) this.winded = true;
    else if (this.breath > 0.35) this.winded = false;
    player.pace = this.grip || this.cuffs || this.hands.size ? 0 : (this.arms.aiming || this.arms.busy ? 0.5 : 1) * (this.bumped > 0 || this.guarding ? 0.45 : 1) * (this.sneaking || body.rising ? SNEAK : PACE * (body.health < 40 ? 0.88 : 1) * (this.winded && running ? BREATH.winded : 1));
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
      if (!this.lab) for (const beat of story.update(dt, { player: [feet.x, feet.z], mood: this.about ? this.hunter.mood : null, up: !body.down && !this.waking && !now.under, sees: this.beheld(), near: this.about ? this.mira.distance(feet) : undefined })) this.happen(beat);
    }
    this.show();
    this.meters();
    this.marks.update(dt, uniforms.uWet.value);
    this.lamps.turn(dt);
    this.church.update(this.stage.player.feet.x, this.stage.player.feet.z, this.inside);
    if (this.driving) this.follow(dt, this.driving);
    else this.shoulder(real);
    if (this.outro) this.epilogue(dt);
    this.debugCam?.();
  }
  private clock = '';
  private winded = false;

  /** The one in the raincoat: what they sense, what they do, and what comes of it. */
  private chase(dt: number, now: { aboard: boolean; under: boolean }): void {
    const { mira, hunter, body, stage } = this, { player, trams } = stage, { feet } = player, w = mira.walker;
    if (!this.about) { mira.hide(); return; }
    if (this.night) { this.company(dt); return; }
    const far = mira.distance(feet), out = now.aboard || now.under;
    // Left far behind (a tram, a car, a night on a bench): there again, a street away and out of sight.
    if (far > 150 && !mira.doll) this.behind(55, 95);
    this.hold(dt, out);
    if (mira.doll) hunter.reel(2.5);
    else if (this.grip) this.seen = true;
    else if (mira.reels > 0) w.stand(dt, [feet.x, feet.z]);
    else if (this.story.chapter === 'carry' && this.story.warned && !mira.helpless) this.haunt(dt, far);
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
        if (this.shout <= 0 && far < 40) { this.shout = 9 + Math.random() * 6; const n = Math.floor(Math.random() * text.jakt.shout.length); stage.hud.say(`”${text.jakt.shout[n]}”`, 3); this.speak('shout', n, mira); }
        if (far < REACH && !(this.driving && Math.abs(this.driving.speed) > 2) && !body.down && !body.rising && !out && !this.waking) this.seize();
      }
    }
    // The trams do not stop for anyone.
    if (!mira.doll) {
      const hit = trams?.inTheWay(w.x, w.z);
      if (hit && Math.abs(hit.tram.state.speed) > DEADLY && inFootprint(hit.section, w.x, w.z, 0.3)) mira.strike(blowOf(hit.section, hit.tram.state.speed, w.x, w.z, false), 9);
    }
    if (!mira.helpless) {
      const { face } = mira.person;
      face.mood = hunter.mood === 'chase' ? 'worried' : 'calm';
      face.at = far < 25 && !out ? this.me.bones.get('head')!.getWorldPosition(this.lookedAt) : null;
    }
    mira.update(dt, far < 260 && !now.under);
  }
  private seen = false;

  /** Seconds the street holds its breath, and how far the hand is up. */
  private hold2 = 0;
  private hand = 0;
  private moved = 0;
  private readonly shake = new Quaternion();
  readonly music = new Music();

  /** The player looks at the one in the raincoat, and nothing is between. */
  private beheld(): boolean {
    const { mira } = this, { camera } = this.stage.player, w = mira.walker;
    if (!this.about || this.night || mira.doll) return false;
    const dx = w.x - camera.position.x, dz = w.z - camera.position.z, d = Math.hypot(dx, dz) || 1;
    camera.getWorldDirection(CHEST);
    if (d > 75 || (dx * CHEST.x + dz * CHEST.z) / (d * Math.hypot(CHEST.x, CHEST.z)) < 0.86) return false;
    return this.sight(EYE.copy(camera.position), CHEST.set(w.x, mira.y + 1.4, w.z)) > 0.98;
  }

  /** Whoever carries the parcel is followed from lamp to lamp: never seen on the way there, always there when looked for. */
  private haunt(dt: number, far: number): void {
    const { mira, story, stage } = this, { feet } = stage.player, w = mira.walker;
    w.stand(dt, [feet.x, feet.z]);
    this.moved -= dt;
    if (story.looks % 2 || this.hold2 > 0 || story.looks > 3 || this.moved > 0) return;
    this.moved = 0.8;
    const [near, off] = story.looks ? [6.5, 10] : [12, 18];
    if (far > near - 2.5 && far < off + 5 && stage.lights.levelAt(w.x, w.z) > 0.3 && this.clear(w.x, w.z)) return;
    if (this.visible(w.x, w.z)) return;
    this.lamp(near, off);
  }

  /** Whether one would be seen from here, once looked for. */
  private clear(x: number, z: number): boolean {
    const { feet } = this.stage.player;
    return this.sight(EYE.set(feet.x, feet.y + 1.6, feet.z), CHEST.set(x, feet.y + 1.4, z)) > 0.98;
  }

  /** Puts them in the light behind the player's back, where they are seen by who turns round. */
  private lamp(near: number, far: number): void {
    const { player, lights } = this.stage, { feet, yaw } = player;
    let best: Pt | null = null, most = 0;
    for (let i = 0; i < 26; i++) {
      const at = this.ground.somewhere(feet.x, feet.z, near, far, Math.random);
      if (!at || this.visible(...at)) continue;
      const d = Math.hypot(at[0] - feet.x, at[1] - feet.z), back = ((at[0] - feet.x) * Math.sin(yaw) + (at[1] - feet.z) * Math.cos(yaw)) / d;
      if (back < 0.1) continue;
      const worth = 0.2 + back * 0.5 + Math.min(0.8, lights.levelAt(...at));
      if (worth > most && this.clear(...at)) { most = worth; best = at; }
    }
    if (best) { this.mira.place(...best); this.mira.walker.yaw = Math.atan2(feet.x - best[0], feet.z - best[1]); }
  }

  /** An open hand held up, and a slow no. */
  private warnPose(dt: number): void {
    this.held += ((this.grip ? 1 : 0) - this.held) * (1 - Math.exp(-dt * 12));
    if (this.held > 0.02) {
      const { bones, root } = this.mira.person, L = this.me.bones.get('lowerarm_l')!.getWorldPosition(new Vector3()), R = this.me.bones.get('lowerarm_r')!.getWorldPosition(new Vector3());
      root.updateWorldMatrix(true, true);
      // A hand round each of one's arms, whichever is nearest.
      const across = (p: Vector3) => root.worldToLocal(p.clone()).x, [l, r] = across(L) > across(R) ? [L, R] : [R, L];
      for (const [s, to] of [['l', l], ['r', r]] as const) { const hand = bones.get(`hand_${s}`)!; to.y += 0.07; reach(bones.get(`upperarm_${s}`)!, bones.get(`lowerarm_${s}`)!, hand, hand.getWorldPosition(new Vector3()).lerp(to, this.held)); }
    }
    if (this.outro?.who) this.lift(this.mira.person);
    this.hand += ((this.hold2 > 0 ? 1 : 0) - this.hand) * (1 - Math.exp(-dt * 5));
    if (this.hand < 0.02) return;
    const { bones, root } = this.mira.person, hand = bones.get('hand_r')!, k = this.hand;
    root.updateWorldMatrix(true, true);
    const now = root.worldToLocal(hand.getWorldPosition(new Vector3()));
    reach(bones.get('upperarm_r')!, bones.get('lowerarm_r')!, hand, root.localToWorld(now.lerp(new Vector3(-0.27, 1.46, 0.40), k)));
    turnWorld(bones.get('head')!, this.shake.setFromAxisAngle(UP, Math.sin(this.hold2 * 4.6) * 0.42 * k));
  }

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
    this.me.fists.stop();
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
        this.me.scars.dressed(0.6);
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
    this.me.scars.struck(Math.sin(mira.walker.yaw), Math.cos(mira.walker.yaw), mira.walker.yaw + Math.PI, marks.bloody, 0.5);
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
      case 'label': this.music.mood = 'hush'; void this.end(); break;
      case 'turned': this.hold2 = 3; this.panel.pocket(); this.sounds.play('low'); break;
      case 'nearer': this.panel.pocket(); this.sounds.play('sting', undefined, 0.8); break;
      case 'whisper':
        this.hold2 = 3;
        this.panel.pocket();
        this.stage.hud.say(`”${text.jakt.whisper}”`, 4);
        this.voices.say('whisper', { x: this.mira.walker.x, y: this.mira.y + 1.6, z: this.mira.walker.z });
        break;
      // Into the dark, wherever that is.
      case 'gone': this.hold2 = 0; this.moved = 0; if (this.story.looks > 3) this.behind(30, 48); else this.haunt(0, Infinity); break;
      case 'lose': void this.lost(); break;
    }
  }

  private message(id: Message | Note): void {
    const mira = id.startsWith('mira');
    this.sounds.play('phone');
    this.panel.message(mira ? text.jakt.mira : text.jakt.vaxeln, id in text.jakt.msg ? text.jakt.msg[id as Message] : text.jakt.notes[id as Note], this.clock, 8, mira);
    if (id in text.jakt.msg) this.voices.say(id);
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
    const n = await this.ask(t.labelTitle, this.story.heard ? t.labelText.replace('\n', `\n${t.labelHeard}\n`) : t.labelText, [t.leave, t.openIt, t.throw]);
    this.ending = n;
    this.story.end();
    this.tale = { deed: DEEDS[n], heard: this.story.heard };
    this.comes = 9;
    this.stage.hud.say(t.said[n], 8);
    this.fall('call');
  }
  /** What was done with the parcel: 0 left at the door, 1 opened, 2 taken along with Mira; null before that. */
  ending: number | null = null;
  /** Seconds until it is said what the choice means. */
  private comes = 0;
  /** And in the end, one of six (`endOf`). */
  finale: number | null = null;

  /** The night begins, or goes on from a place got to before. */
  private fall(act: 'call' | 'station'): void {
    const { stage, arms } = this;
    this.night = new Night(stage.touchMode, act, this.tale);
    this.ally = this.night.mira !== 'gone';
    if (this.horde) this.horde.keen = this.tale.deed === 'left' ? DULL : 1;
    this.wanted.clear();
    this.quiet();
    this.crowd?.clear();
    if (this.crowd) this.crowd.most = 0;
    for (const c of this.traffic.cars) if (c !== this.car) this.traffic.leave(c);
    if (act === 'station') { arms.hasBar = true; arms.gun.give(8); this.about = this.ally; if (this.tale.deed === 'opened') this.line = 0; }
  }

  /** Goes on at Domkyrkan (0), Brunnsparken (1) or outside Grand Central (2). */
  resume(place: number, tale: Tale = { deed: 'left', heard: false }): void {
    this.story.end();
    this.box.visible = false;
    this.tale = tale;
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
    // They do not follow one in there.
    if (this.inside) { this.wanted.clear(); this.quiet(); this.crowd?.clear(); }
    if (this.about) this.beside(3, 6);
  }

  /** Mira to somewhere near. */
  private beside(near: number, far: number): void {
    const { feet } = this.stage.player, at = this.floor.somewhere(feet.x, feet.z, near, far, Math.random);
    if (at) this.mira.place(...at);
  }

  /** Mira, once on one's side: near one, and at whoever comes near. */
  private company(dt: number): void {
    const { mira, horde, stage } = this, { feet } = stage.player, w = mira.walker, far = mira.distance(feet);
    if (!this.ally && this.night!.act !== 'call' && this.night!.act !== 'first' && !this.visible(w.x, w.z)) this.about = false;
    // Out over the same street as the player, once it is over.
    if (this.outro) { w.stand(dt, [w.x - Math.sin(this.outro.yaw) * 9, w.z - Math.cos(this.outro.yaw) * 9]); mira.update(dt, true); return; }
    if (this.night!.mira === 'called' && !mira.helpless) { w.stand(dt, [BOARD.x, BOARD.z]); mira.person.face.mood = 'worried'; mira.update(dt, true); return; }
    if (far > 55 && !this.driving && !mira.doll) this.beside(10, 22);
    if (!mira.helpless) {
      let foe: Dead | null = null, best = this.ally ? 8 : 0;
      for (const d of horde?.up ?? []) { const off = Math.hypot(d.walker.x - w.x, d.walker.z - w.z); if (off < best && d.distance(feet) < 13) { best = off; foe = d; } }
      this.blowIn -= dt;
      if (foe && best < 1.3) {
        w.stand(dt, [foe.walker.x, foe.walker.z]);
        if (this.blowIn <= 0) {
          this.blowIn = this.cheer > 0 ? 0.7 : 1.25;
          const dx = foe.walker.x - w.x, dz = foe.walker.z - w.z, d = Math.hypot(dx, dz) || 1;
          this.beat(mira, foe, mira.person.fists.next(), [dx / d, 0, dz / d], this.cheer > 0 ? 55 : 38, this.cheer > 0 ? 34 : 24);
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
    if (got) { body.health = Math.min(100, body.health + got); this.me.blood.value *= 0.5; this.me.scars.dressed(0.6); this.sounds.play('dressing'); stage.hud.say(text.jakt.dressing, 2.5); }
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
    // The pistol is missed, and one of them comes to look for it: the only one still out.
    if (this.missing > 0 && !this.inside) {
      this.missing -= dt;
      if (this.missing <= 0 && night.act === 'station') { this.report('theft'); this.message('missing'); }
    }
    if (this.patrolCar && !this.traffic.cars.includes(this.patrolCar)) { this.marked.delete(this.patrolCar); this.patrolCar = null; }
    for (const b of night.update(dt, { player: [feet.x, feet.z], inside: this.inside, killed: horde.killed, smashed: board?.smashed ?? 0, up: !this.body.down && !this.waking })) this.happens(b);
    if (!this.night) return;
    this.telephones(dt, night);
    this.stretch(night);
    horde.mix = mixOf(night.act, night.wave);
    if (this.night.act === 'free' && this.fought !== night.wave) { this.fought = night.wave; this.tasks.begin(); }
    // A phone draws only so many figures.
    horde.want = night.want > 1 && stage.touchMode ? Math.max(1, night.want - (this.crowd?.police.length ?? 0)) : night.want;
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
      case 'gun': this.unarmed = this.checkpoint; if (!this.missed) { this.missed = true; this.missing = 16; } arms.gun.give(8); hud.say(touchMode ? t.gunTouch : t.gun, 9); break;
      case 'shots': if (arms.gun.owned) { arms.gun.give(beat.n); hud.say(t.shots.replace('{n}', String(beat.n)), 4); } break;
      case 'checkpoint': this.checkpoint = { at: [feet.x, feet.z], yaw: player.yaw }; this.body.health = Math.max(this.body.health, 70); this.save(); break;
      case 'wave': sounds.play('sting'); break;
      case 'open': this.board?.unlock(); sounds.play('glass'); break;
      case 'silence': horde?.fall(); sounds.play('crash'); this.landed(0.2); try { localStorage.removeItem(SAVED); } catch { /* Nothing kept. */ } break;
      case 'phone': this.ringing = 0; hud.say(t.ringText, 7); break;
      case 'line': this.line = 0; break;
      case 'mira':
        this.ally = true;
        if (!this.about) { this.about = true; this.beside(4, 8); }
        hud.say(beat.now === 'called' ? t.miraStill : t.miraComes, 7);
        if (beat.now === 'called') sounds.play('ring', { x: this.mira.walker.x, y: this.mira.y + 1.4, z: this.mira.walker.z });
        break;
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
    if (at !== undefined) try { localStorage.setItem(SAVED, `${at}${kept(this.tale)}`); } catch { /* This time only. */ }
  }

  /** Mira stands there with a telephone, within reach. */
  private get miraHere(): boolean { return this.night?.mira === 'called' && this.about && !this.body.down && !this.waking && this.mira.distance(this.stage.player.feet) < 1.9; }

  /** The telephone taken out of Mira's hand: one more to throw. */
  private free(): void {
    if (!this.night?.freed()) return;
    this.me.play('pick', false, 1.6);
    this.sounds.play('glass', { x: this.mira.walker.x, y: this.mira.y + 1.2, z: this.mira.walker.z });
    this.phones = Math.min(POCKETS, this.phones + 1);
    this.cheer = CHEER * 2;
    this.stage.hud.say(text.jakt.miraFree, 5);
  }

  /** The telephones that ring by themselves: one's own at the end, Mira's, and the one out of the parcel. */
  private telephones(dt: number, night: Night): void {
    const { sounds, mira, stage } = this, t = text.jakt, every = (s: number, len: number) => Math.floor(s / len) !== Math.floor((s - dt) / len);
    if (this.comes > 0 && (this.comes -= dt) <= 0) stage.hud.say(t.comes[DEEDS.indexOf(this.tale.deed)], 9);
    if (this.ringing !== null) { this.ringing += dt; if (this.ringing === dt || every(this.ringing, 2.6)) sounds.play('ring'); }
    this.shrill += dt;
    if (night.mira === 'called' && every(this.shrill, 3.1)) sounds.play('ring', { x: mira.walker.x, y: mira.y + 1.4, z: mira.walker.z });
    if (this.line === null || this.phones || night.act === 'answer' || night.act === 'over') return;
    this.line -= dt;
    if (this.line > 0) return;
    this.line = BACK;
    this.phones = 1;
    sounds.play('send');
    const again = this.taught.has('told-line');
    this.taught.add('told-line');
    stage.hud.say(again ? t.lineBack : stage.touchMode ? t.lineTouch : t.line, again ? 3 : 7);
  }
  private shrill = 0;

  /** One's own telephone is answered, or left ringing behind the doors: the night is over. */
  private finish(answered: boolean): void {
    const { night, stage, mira, board } = this, { player } = stage, { feet } = player;
    if (!night || this.outro) return;
    this.ringing = null;
    night.act = 'over';
    const end = endOf(this.tale, this.ally, answered), turn = player.yaw;
    this.finale = end;
    player.resetInput();
    this.arms.stop();
    if (this.ally) {
      // Beside one, whichever side there is room on.
      const c = Math.cos(turn), s = Math.sin(turn), side = [1.1, -1.1].find((k) => this.floor.open(feet.x + c * k, feet.z - s * k));
      this.about = true;
      if (side !== undefined) mira.place(feet.x + c * side, feet.z - s * side); else this.beside(1, 2.5);
    }
    if (answered) { this.voices.hush(); this.sounds.play('low'); if (board) board.awake = true; }
    else if (end === 3) { const x = feet.x - Math.sin(turn) * 1.9, z = feet.z - Math.cos(turn) * 1.9; this.box.position.set(x, stage.rider.groundAt(x, z), z); this.box.rotation.y = turn + 0.4; this.box.visible = true; }
    this.panel.cinema(true);
    this.outro = { t: 0, end, at: feet.clone(), yaw: turn, who: end === 2 ? mira : null };
  }

  /** How it ended is seen before it is told: close to whoever has the telephone, or up and away over the wet street. */
  private epilogue(dt: number): void {
    const o = this.outro!, { stage, mira } = this, { player, physics } = stage, { camera, feet } = player, was = o.t, answered = o.end < 3;
    o.t += dt;
    player.enabled = false;
    // Turned the way the picture is taken from.
    this.square = o.yaw + Math.PI;
    this.squared = 0.5;
    const past = (s: number) => was < s && o.t >= s;
    if (!answered) stage.rain(Math.max(0, 1 - o.t / 3.5));
    if (answered) this.lifted += (1 - this.lifted) * (1 - Math.exp(-dt * 5));
    if (o.end === 5 && past(2.2)) { this.sounds.play('clang'); this.sounds.play('glass', { x: o.at.x, y: o.at.y + 0.1, z: o.at.z }); }
    if (!answered && past(3.6)) this.sounds.play('bell');
    const k = Math.min(1, o.t / OUTRO), ease = k * k * (3 - 2 * k), who = o.who && !mira.helpless ? mira.person : this.me;
    const face = who.bones.get('head')!.getWorldPosition(EYE), ahead = o.yaw + Math.PI, right = o.who ? Math.sign((mira.walker.x - feet.x) * Math.cos(ahead) - (mira.walker.z - feet.z) * Math.sin(ahead)) || 1 : 1;
    const [far, up, round] = answered ? [2.1 - 0.9 * ease, 0.04, (0.6 - 0.25 * ease) * (o.who ? right : -1)] : [3.6 + 2.6 * ease, -0.25 + 1.1 * ease, 0.45 + 0.3 * ease];
    const way = CHEST.set(Math.sin(ahead + round) * far, up, Math.cos(ahead + round) * far), long = way.length();
    way.divideScalar(long);
    const hit = physics.world.castShape(face, { x: 0, y: 0, z: 0, w: 1 }, way, new physics.R.Ball(0.2), 0, long, true, undefined, undefined, player.collider);
    camera.position.copy(face).addScaledVector(way, hit ? Math.max(0.5, hit.time_of_impact) : long);
    camera.lookAt(face.x, face.y - (answered ? 0.05 : 0.4), face.z);
    if (was < OUTRO && o.t >= OUTRO) void this.told(o.end);
  }

  /** The hand with the telephone up to the ear. */
  private lift(p: Person): void {
    if (this.lifted < 0.02) return;
    const { bones, root } = p, hand = bones.get('hand_r')!;
    root.updateWorldMatrix(true, true);
    const ear = root.worldToLocal(bones.get('head')!.getWorldPosition(new Vector3())).add(CHEST.set(p === this.me ? -0.13 : -0.19, 0.02, p === this.me ? 0.03 : 0.07)), now = root.worldToLocal(hand.getWorldPosition(new Vector3()));
    reach(bones.get('upperarm_r')!, bones.get('lowerarm_r')!, hand, root.localToWorld(now.lerp(ear, this.lifted)));
    this.cell.visible = true;
    this.cell.position.copy(root.localToWorld(ear.add(CHEST.set(0.035, 0.03, 0.02))));
    this.cell.rotation.set(0.35, root.rotation.y - Math.PI / 2, 0);
  }

  /** The end told, and what to do now. */
  private async told(end: number): Promise<void> {
    const t = text.jakt, { title, text: body } = t.ends[end];
    let all = [end];
    try { all = seen(JSON.parse(localStorage.getItem(SEEN) ?? '[]'), end); localStorage.setItem(SEEN, JSON.stringify(all)); } catch { /* This time only. */ }
    const lines = [body, this.score.results.length ? t.graded.replace('{g}', this.score.results.map((r) => r.grade).join(' ')) : '', all.length < ENDS ? t.endsSeen.replace('{n}', String(all.length)).replace('{of}', String(ENDS)) : t.endsAll];
    const n = await this.ask(title, lines.filter(Boolean).join('\n'), [t.again, t.freePlay, t.walkOn]);
    this.outro = null;
    this.lifted = 0;
    this.panel.cinema(false);
    this.cell.visible = this.box.visible = false;
    if (this.board) this.board.awake = false;
    if (n === 0) this.restart();
    else if (n === 1) { this.score.clear(); this.night!.free(); this.stage.hud.say(t.freeOn, 6); }
    else this.dawn();
  }

  /** The city as it was. */
  private dawn(): void {
    this.night = null;
    this.ringing = this.outro = this.line = null;
    this.lifted = 0;
    this.panel.cinema(false);
    this.cell.visible = false;
    this.about = false;
    this.horde?.clear();
    this.traffic.most = this.stage.touchMode ? CARS.phone : CARS.desk;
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
    this.tale = { deed: 'left', heard: false };
    this.comes = 0;
    this.stage.rain(1);
    this.box.position.set(PICKUP[0], this.stage.rider.groundAt(...PICKUP), PICKUP[1]);
    this.board?.remove();
    this.board = this.hall = null;
    if (this.stage.world.under) this.stage.world.under = false;
    this.caught = 0;
    this.hunter = new Hunter(Math.random, (from, near, far) => this.ground.somewhere(from[0], from[1], near, far, Math.random));
    this.marks.clear();
    this.getOut();
    this.wanted.clear();
    this.quiet();
    this.grip = null;
    this.hold2 = this.moved = 0;
    this.missed = false;
    this.missing = 0;
    this.unarmed = null;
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
    this.me.scars.heal();
    this.checkpoint = this.first;
    void this.dark(() => this.put(this.first.at[0], this.first.at[1], this.first.yaw));
  }
  private readonly first: { at: Pt; yaw: number };

  /** What the player is told by the picture's edge, the heart and the line under the clock. */
  private show(): void {
    this.keyed();
    const { hunter, mira, body, story, panel } = this, { feet } = this.stage.player;
    if (this.night) { this.shows(this.night); return; }
    const hunted = this.about && !over(story) && (hunter.mood === 'chase' || hunter.mood === 'search');
    const far = this.about ? mira.distance(feet) : Infinity;
    const fear = hunted ? Math.max(0, 1 - far / 55) * (hunter.mood === 'chase' ? 1 : 0.7) : this.about && !over(story) ? Math.max(0, 1 - far / 30) * 0.35 : 0;
    this.sounds.fear += (fear - this.sounds.fear) * 0.05;
    this.music.mood = this.hold2 > 0 || story.chapter === 'label' ? 'hush' : over(story) ? 'dread' : hunted ? (hunter.mood === 'chase' ? 'chase' : 'search') : this.about && (story.warned || far < 30) ? 'near' : 'dread';
    this.music.heat = 1;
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
    for (const d of horde?.up ?? []) { near = Math.min(near, d.distance(feet)); d.roofed = this.inside; }
    const fear = this.hands.size ? 1 : Math.max(0, 1 - near / 13) * 0.8;
    sounds.fear += (fear * 0.8 - sounds.fear) * 0.05;
    // Nothing for a breath before every phone rings, and nothing when they fall.
    const { act } = night, fighting = night.called || near < 18;
    this.music.mood = act === 'quiet' ? 'hush' : act === 'answer' ? 'near' : act === 'over' ? (this.inside ? 'hush' : 'dawn') : this.inside ? 'hall' : fighting ? 'fight' : 'near';
    this.music.heat = night.called ? 1 : fighting ? 0.85 : 0.7;
    this.fear = fear;
    panel.setEye(null);
    const { gun } = arms;
    panel.setGun(gun.owned ? { loaded: gun.loaded, spare: gun.spare, loading: gun.loading > 0, aim: arms.aiming, spread: gun.spread } : null);
    const m = to ? String(Math.round(Math.hypot(to[0] - feet.x, to[1] - feet.z) / 5) * 5) : '', n = String(night.left ?? 0), w = String(night.wave);
    const goal = { call: t.goalCall, first: t.goalFirst, brunn: t.goalBrunn, station: t.goalStation, wave: t.goalWave, strike: t.goalStrike, quiet: t.goalQuiet, answer: t.goalAnswer, over: '', free: t.goalRound, rest: t.goalRest.replace('{w}', String(night.wave + 1)) }[night.act];
    panel.setGoal(goal.replace('{m}', m).replace('{n}', n).replace('{w}', w).replace('{r}', String(this.record)));
  }

  private listing = false;
  /** What the keys do right now, if one wants to see it. */
  private keyed(): void {
    const { stage, arms, panel } = this, { touchMode } = stage, t = text.jakt, help = keyName(settings.key('help'));
    if (!this.listing) { panel.setKeys(null, help); return; }
    const name = (k: Key): string => {
      if (k === 'walk') return touchMode ? t.keysOn.stick : (['forward', 'left', 'back', 'right'] as const).map((a) => keyName(settings.key(a))).join('');
      if (k === 'left') return t.keysOn.left;
      if (k === 'right') return touchMode ? t.aim : t.keysOn.right;
      if (k === 'punch' && touchMode) return t.punch;
      if (k === 'C' && touchMode) return t.sneak;
      if (k === 'run' && touchMode) return t.keys.run;
      return k === 'run' || k === 'jump' || k === 'use' || k === 'punch' ? keyName(settings.key(k)) : k;
    };
    const rows = working({ on: this.driving ? 'car' : stage.rider.scooter ? 'scooter' : 'foot', held: !!this.grip || !!this.cuffs || this.hands.size > 0, armed: arms?.gun.owned ?? false, phones: this.phones > 0, touch: touchMode })
      .map(([keys, does]): [string[], string] => [(touchMode ? keys.filter((k) => k !== 'left') : keys).map(name), t.keys[does]]);
    panel.setKeys(touchMode ? rows : [...rows, [[help], t.keys.hide]], help);
  }

  /** Whether the sound is on, for the button and the next time. */
  private kept(): void {
    const on = this.stage.hud.soundButton.getAttribute('aria-pressed') !== 'false';
    this.panel.setSound(on, keyName(settings.key('mute')));
    try { localStorage.setItem(SOUND, on ? 'on' : 'off'); } catch { /* This time only. */ }
  }

  /** Health, breath, and the scooter's burst, with how to use it until that is known. */
  private meters(): void {
    const { turbo, stage, panel } = this, scooter = stage.rider.scooter !== null;
    if (stage.touchMode) {
      const held = !!this.grip || !!this.cuffs || this.hands.size > 0, free = !held && !scooter && !this.driving, t = text.jakt;
      panel.setButtons({ sneak: free, strike: held || free, aim: free && this.arms.gun.owned, guard: free, toss: !held && !this.driving && this.phones > 0 }, { sneak: this.sneaking, aim: this.aimKey }, { strike: this.arms.aiming ? t.fire : held ? t.tear : t.punch, toss: `${t.toss} ${this.phones}` });
    }
    panel.feel(Math.min(1, Math.max(0, (45 - this.body.health) / 45)), this.night ? this.fear * 0.4 : this.sounds.fear * 0.55);
    panel.setLife(this.body.health, this.breath);
    if (turbo.on && !this.bursting) { this.bursts++; try { localStorage.setItem(BURSTS, String(this.bursts)); } catch { /* This time only. */ } }
    this.bursting = turbo.on;
    const hint = scooter && !turbo.on && turbo.charge > 0.98 && this.bursts < LEARNT ? (stage.touchMode ? text.jakt.turboHintTouch : text.jakt.turboHint.replace('{key}', keyName(settings.key('run')))) : null;
    panel.setTurbo(scooter ? turbo.charge : null, turbo.on, hint);
  }
  private fear = 0;
  /** Under the street, where no car is heard. */
  private sunken = false;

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
    this.quiet();
    void this.dark(() => {
      const { at, yaw } = this.checkpoint;
      this.panel.setDead(null);
      this.body.rise(0.01, () => this.put(at[0], at[1], yaw));
      if (this.night) {
        this.body.health = 100;
        this.me.blood.value = this.marks.bloody ? 0.12 : 0;
        this.me.scars.heal();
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
      this.me.scars.dressed(0.7);
      if (this.about) { this.behind(45, 80); this.hunter.reel(9); }
      hud.say(this.story.deaths === 0 ? text.jakt.wake : text.jakt.wakeFar, 6);
      this.story.died().forEach((b) => this.happen(b));
    });
  }

  hear(out: AudioOut | null, dt: number): void {
    this.sounds.spent = Math.max(0, Math.min(1, Math.max((70 - this.body.health) / 70, 1 - this.breath * 1.3)));
    const { camera, feet, yaw } = this.stage.player, { ears } = this.sounds;
    Object.assign(ears.at, { x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw });
    ears.inside = this.inside;
    this.sounds.update(out, dt);
    if (out) ears.drive(out, this.sunken ? [] : this.traffic.cars.map((c) => ({ of: c, x: c.x, y: feet.y + 0.6, z: c.z, speed: c.speed, vx: Math.sin(c.yaw) * c.speed, vz: Math.cos(c.yaw) * c.speed, own: c === this.car && !!this.driving, gives: c.parked && c !== this.car ? 0 : c === this.car && !this.driving ? 0 : c.wear.power })), this.stage.touchMode ? 2 : 4, uniforms.uWet.value);
    else ears.hush();
    this.voices.still = this.hold2 > 0.4;
    this.voices.update(out, dt);
    this.music.update(out, dt, this.voices.speaking);
    this.panel.setSpeaking(this.voices.speaking);
  }
}
