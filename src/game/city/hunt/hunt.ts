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
import { STREET_Y, type Pt } from '../geo';
import type { DrawnTram, Trams } from '../trams';
import type { CityWorld } from '../world';
import { PICKUP } from '../evening/delivery';
import { Actor } from './actor';
import { Body, type Blow } from './body';
import { Hunter, noiseOf } from './hunter';
import { Marks, type Follower } from './marks';
import { Ground, OPEN, type WalkFile } from './nav';
import { Panel } from './panel';
import { people, type Person } from './person';
import { HuntSounds } from './sounds';
import { Story, type Beat, type Message } from './story';
import { bag, parcel } from './things';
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
  get camera(): boolean { return this.body.down !== null || this.debugCam !== null; }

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
    // Hurt before it all began.
    this.mira.wounded = true;
    this.mira.person.blood.value = this.marks.bloody ? 0.26 : 0;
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
    window.setTimeout(() => this.land(), 190);
  }

  /** Where the fist is when the arm is out: whoever stands there gets it. */
  private land(): void {
    const { feet } = this.stage.player, yaw = this.me.root.rotation.y;
    const { mira, hunter } = this;
    if (this.about && !mira.helpless && mira.distance(feet) < 1.9) {
      const ahead = ((mira.walker.x - feet.x) * Math.sin(yaw) + (mira.walker.z - feet.z) * Math.cos(yaw)) / Math.max(0.1, mira.distance(feet));
      if (ahead > 0.3) {
        this.sounds.play('punch');
        mira.person.play('hit');
        this.marks.spray(mira.walker.x, feet.y + 1.5, mira.walker.z, { x: Math.sin(yaw), z: Math.cos(yaw) }, 22, 2);
        if (this.marks.bloody) mira.person.blood.value = Math.min(0.7, mira.person.blood.value + 0.08);
        hunter.reel(3.2);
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
    if (inFootprint(section, x, z, 0.32)) this.strike(this.tramBlow({ tram, section }, x, z));
    return true;
  }

  private tramBlow({ tram, section: f }: { tram: DrawnTram; section: Footprint }, x: number, z: number): Blow {
    const v = tram.state.speed, way = Math.sign(v), across = Math.sign(-(x - f.x) * f.dz + (z - f.z) * f.dx) || 1;
    const k = Math.min(12, Math.abs(v)) * 1.05;
    return { x: f.dx * way * k - f.dz * across * 1.6, y: 2.4 + k * 0.12, z: f.dz * way * k + f.dx * across * 1.6, damage: Math.abs(v) > 5 ? 100 : 60, low: false };
  }

  update(dt: number, now: { aboard: boolean; under: boolean; daylight: number; clock: string }): void {
    const { player } = this.stage, { body, story } = this;
    this.tempo = body.tempo;
    this.clock = now.clock;
    const running = player.stepped > 0 && player.running && !this.sneaking;
    this.breath = Math.max(0, Math.min(1, this.breath + (running ? -dt / BREATH.out : dt / BREATH.back)));
    if (this.breath === 0) this.winded = true;
    else if (this.breath > 0.35) this.winded = false;
    player.pace = this.sneaking || body.rising ? SNEAK : PACE * (body.health < 40 ? 0.88 : 1) * (this.winded && running ? BREATH.winded : 1);
    if (body.down && body.still && !this.waking) {
      if (body.dead) this.killed();
      else this.stand();
    }
    if (!this.panel.asking) {
      this.chase(dt, now);
      const { feet } = player;
      for (const beat of story.update(dt, { player: [feet.x, feet.z], mood: this.about ? this.hunter.mood : null, up: !body.down && !this.waking && !now.under })) this.happen(beat);
    }
    this.show();
    this.marks.update(dt, uniforms.uWet.value);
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
    if (mira.doll) hunter.reel(2.5);
    else if (!mira.helpless) {
      this.look -= dt;
      if (this.look <= 0) {
        this.look = 0.16;
        const eye = EYE.set(w.x, mira.y + 1.6, w.z);
        this.sight1 = far < 90 && this.sight(eye, CHEST.set(feet.x, feet.y + (this.sneaking ? 0.75 : 1.35), feet.z)) > 0.985;
      }
      const speed = stage.rider.scooter ? stage.rider.scooter.speed : dt > 0 ? player.stepped / dt : 0;
      const senses = {
        x: w.x, z: w.z, yaw: w.yaw, player: [feet.x, feet.z] as Pt, sight: this.sight1 && !out, light: stage.lights.levelAt(feet.x, feet.z),
        sneaking: this.sneaking, noise: out ? 0 : noiseOf(speed, this.sneaking, !!stage.rider.scooter), trail: this.scent(w.x, w.z),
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
        if (far < REACH && !body.down && !body.rising && !out) this.grab();
      }
    }
    // The trams do not stop for anyone.
    if (!mira.doll) {
      const hit = trams?.inTheWay(w.x, w.z);
      if (hit && Math.abs(hit.tram.state.speed) > DEADLY && inFootprint(hit.section, w.x, w.z, 0.3)) mira.strike(this.tramBlow(hit, w.x, w.z), 9);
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

  /** Got hold of: torn loose, and it costs. The third time there is a bench. */
  private grab(): void {
    const { hud, player } = this.stage, { body, marks, mira } = this, { feet } = player;
    this.caught++;
    this.sounds.play('gasp');
    this.sounds.play('punch', undefined, 0.7);
    this.stage.rider.stepOff();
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
