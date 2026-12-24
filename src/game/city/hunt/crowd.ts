// The others out this evening: people on their way somewhere, who jump out of a car's way, run from trouble and lie
// there if they were too slow; and the police, once someone has reason to call them.

import { Vector3, type Group } from 'three';
import type { Pt } from '../geo';
import { Actor, type Around } from './actor';
import type { Blow } from './body';
import { BLOW, Fighter, GRIT, LANDS } from './fight';
import type { Punch } from './fists';
import { CHASE } from './police';
import type { Marks } from './marks';
import type { Ground } from './nav';
import type { Walker } from './walker';
import type { Person } from './person';
import type { HuntSounds } from './sounds';
import type { Car, Soul } from './traffic';
import { inFootprint, type Footprint } from '../aside';

interface Mind { actor: Actor; to: Pt | null; pace: number; rest: number; scared: number; from: Pt; leap: number; gone: number }

export interface Setting {
  group: Group; ground: Ground; marks: Marks; sounds: HuntSounds; around: Around;
  /** Whether a place is seen by the player. */
  visible(x: number, z: number): boolean;
  light(x: number, z: number): number;
  /** Someone's fist reaches the player. */
  blow(by: Actor): void;
}

/**
 * How a tram or a car throws whoever it meets. Slowly it only topples them; at town speed the legs go and the body comes
 * up over the bonnet; faster than that it is thrown. A fifth is added to what a body really gets, so that it shows.
 */
export function blowOf(f: Footprint, speed: number, x: number, z: number, low: boolean): Blow {
  const way = Math.sign(speed), across = Math.sign(-(x - f.x) * f.dz + (z - f.z) * f.dx) || 1, fast = Math.abs(speed);
  const k = fast * (low ? 0.9 + fast * 0.003 : 1.05), up = low ? (fast < 5 ? 0.5 + fast * 0.12 : 1.1 + (fast - 5) * 0.2) : 1.9 + k * 0.14;
  return { x: f.dx * way * k - f.dz * across * 1.4, y: up, z: f.dz * way * k + f.dx * across * 1.4, damage: low ? Math.min(100, 12 + fast * 7) : fast > 5 ? 100 : 60, low };
}

const HIT = 2.4;
/** What people in the street strike with. */
const HANDS: Punch[] = ['cross', 'hook', 'jab', 'cross', 'body'];

type Trams = Array<{ sections: Footprint[]; speed: number }>;

/** Whether a place is where a tram is about to be, some three seconds from now. */
function before(trams: Trams, x: number, z: number, margin: number): Footprint | null {
  for (const t of trams) if (Math.abs(t.speed) > 0.5) for (const f of t.sections) {
    if (Math.abs(f.x - x) > 70 || Math.abs(f.z - z) > 70) continue;
    const way = Math.sign(t.speed);
    if (inFootprint({ ...f, dx: f.dx * way, dz: f.dz * way }, x, z, margin, Math.abs(t.speed) * 3 + 4)) return f;
  }
  return null;
}

/** Trams are heard and seen: whoever is in the way of one runs aside, and whoever is about to cross waits. True while they do. */
export function minding(dt: number, w: Walker, trams: Trams, open: (x: number, z: number) => boolean): boolean {
  const f = before(trams, w.x, w.z, 0.5);
  if (f) {
    const side = Math.sign(-(w.x - f.x) * f.dz + (w.z - f.z) * f.dx) || 1;
    const spots = [side, -side].map((s): Pt => [w.x - f.dz * s * 2.6, w.z + f.dx * s * 2.6]).filter(([x, z]) => open(x, z));
    const to = spots.find(([x, z]) => !before(trams, x, z, 0.5)) ?? spots[0];
    if (!to) return false;
    w.go(dt, to, 5.2, 0.1);
    return true;
  }
  const way = w.next;
  const yaw = way ? Math.atan2(way[0] - w.x, way[1] - w.z) : w.yaw;
  for (const d of [0.7, 1.4]) if (before(trams, w.x + Math.sin(yaw) * d, w.z + Math.cos(yaw) * d, 0.5)) { w.stand(dt); return true; }
  return false;
}

export class Crowd {
  readonly minds: Mind[] = [];
  readonly police: Actor[] = [];
  private wait = 0;
  private turn = 0;
  /** Where the police last saw the player. */
  last: Pt = [0, 0];
  private lookout = 0;

  /** A wheel went over someone. */
  over: ((car: Car, at: { side: number; front: number }) => void) | null = null;

  constructor(private readonly set: Setting, private readonly makers: Array<() => Person>, private readonly officer: () => Person, public most: number, private readonly random: () => number = Math.random) {}

  private actor(make: () => Person, at: Pt): Actor {
    const { group, ground, marks, sounds, around } = this.set;
    return new Actor(group, make(), ground, marks, sounds, around, at[0], at[1], 2);
  }

  /** Everyone a driver should stop for, or may run into. */
  souls(out: Soul[]): void {
    for (const a of this.everyone()) if (!a.doll) out.push({ x: a.walker.x, z: a.walker.z, seen: this.set.light(a.walker.x, a.walker.z) });
    else { const h = a.doll.middleOfHips; out.push({ x: h.x, z: h.z, seen: 1 }); }
  }

  everyone(): Actor[] { return [...this.minds.map((m) => m.actor), ...this.police]; }

  /** Something dreadful at a place: whoever is near runs from it. */
  alarm(x: number, z: number, far = 24): void {
    for (const m of this.minds) if (!m.actor.fighter.angry && Math.hypot(m.actor.walker.x - x, m.actor.walker.z - z) < far) { m.scared = 7 + this.random() * 5; m.from = [x, z]; m.to = null; }
  }

  /** Whoever stands within an arm's length before the fist, police too. */
  before(x: number, z: number, yaw: number): Actor | null {
    for (const a of this.everyone()) {
      if (a.helpless) continue;
      const dx = a.walker.x - x, dz = a.walker.z - z, d = Math.hypot(dx, dz);
      if (d < 1.9 && (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / Math.max(0.1, d) > 0.3) return a;
    }
    return null;
  }

  /** Returns who was run over by the player's own car this frame. */
  update(dt: number, feet: Vector3, cars: Car[], mine: Car | null, trams: Array<{ sections: Footprint[]; speed: number }>, hidden: boolean): Actor[] {
    const { ground, visible } = this.set, struck: Actor[] = [];
    this.wait -= dt;
    if (this.minds.length < this.most && this.wait <= 0) {
      this.wait = 0.35;
      const at = ground.somewhere(feet.x, feet.z, 22, 85, this.random);
      if (at && !visible(...at)) {
        // Each kind once before any comes twice.
        const make = this.makers[this.turn++ % this.makers.length];
        this.minds.push({ actor: this.actor(make, at), to: null, pace: 1.15 + this.random() * 0.45, rest: 0, scared: 0, from: at, leap: 0, gone: 0 });
      }
    }
    for (const m of [...this.minds]) {
      const { actor: a } = m, w = a.walker, far = a.distance(feet);
      if (far > 125 || (a.doll && a.doll.age > 40 && !visible(w.x, w.z))) { a.remove(); this.minds.splice(this.minds.indexOf(m), 1); continue; }
      if (a.reels > 0) w.stand(dt, [feet.x, feet.z]);
      else if (!a.helpless && a.fighter.angry > 0 && !hidden) this.brawl(dt, a, feet);
      // On the phone, once there is some way between them.
      else if (!a.helpless && a === this.caller && far > 6) w.stand(dt, [feet.x, feet.z]);
      else if (!a.helpless && !minding(dt, w, trams, (x, z) => ground.open(x, z))) this.walk(dt, m, cars);
      this.meet(a, cars, mine, trams, struck);
      a.update(dt, !hidden && far < 130);
    }
    for (const a of this.police) this.meet(a, cars, mine, trams, struck);
    return struck;
  }

  /** Where a blow at the player is meant: the head, or lower. */
  mark: (low: boolean) => Vector3 = () => new Vector3();

  /** Comes for the player with fists up, the arm back before each blow. */
  private brawl(dt: number, a: Actor, feet: Vector3): void {
    const far = a.distance(feet), to: Pt = [feet.x, feet.z];
    const { walker: w, fighter, person: { fists } } = a, law = this.police.includes(a), dx = (feet.x - w.x) / (far || 1), dz = (feet.z - w.z) / (far || 1);
    if (far < 4) fists.raise(0.5);
    // Steps into the blow, out of reach after it, and round one in between.
    const near = fists.coming ? 0.78 : fighter.resting ? 1.4 : 1;
    if (far > near + 0.1) w.go(dt, to, far > 3 ? 4.4 : fists.coming ? 2.8 : 2.2, near);
    else {
      w.stand(dt, to);
      const out = fighter.resting && !fists.busy && far < 1.35 ? 0.9 : 0, round = fighter.resting ? 0.55 * (Math.sin(this.turn + w.x * 0.7) > 0 ? 1 : -1) : 0;
      const x = w.x + (dz * round - dx * out) * dt, z = w.z + (-dx * round - dz * out) * dt;
      if ((out || round) && this.set.ground.open(x, z)) { w.x = x; w.z = z; }
    }
    if (far > 22) fighter.calm();
    const does = fighter.update(dt, far, true, law ? LANDS.baton : LANDS.fist);
    if (does === 'wind') { const punch = law ? 'baton' : HANDS[Math.floor(this.random() * HANDS.length)]; fists.start(punch, () => this.mark(punch === 'body'), null, BLOW.wind); }
    else if (does === 'land') this.set.blow(a);
  }

  private walk(dt: number, m: Mind, cars: Car[]): void {
    const w = m.actor.walker, { ground } = this.set;
    m.scared = Math.max(0, m.scared - dt);
    m.leap = Math.max(0, m.leap - dt);
    if (m.leap === 0) for (const c of cars) {
      if (Math.abs(c.speed) < 3) continue;
      const ux = w.x - c.x, uz = w.z - c.z, sin = Math.sin(c.yaw) * Math.sign(c.speed), cos = Math.cos(c.yaw) * Math.sign(c.speed);
      const along = ux * sin + uz * cos, across = ux * cos - uz * sin;
      // Heard and seen a second before, by most.
      if (along < 0 || along > 3 + Math.abs(c.speed) * 1.25 || Math.abs(across) > 1.5) continue;
      m.leap = 1.1;
      if (this.random() < 0.22) break;
      const side = Math.sign(across) || 1;
      const to = [3, 2.2].map((r): Pt => [w.x + cos * side * r, w.z - sin * side * r]).find(([x, z]) => ground.open(x, z));
      if (to) { m.to = to; m.rest = 0; m.scared = Math.max(m.scared, 1.2); }
      break;
    }
    if (m.rest > 0) { m.rest -= dt; w.stand(dt); return; }
    if (!m.to) {
      for (let i = 0; i < 6 && !m.to; i++) {
        const at = ground.somewhere(w.x, w.z, m.scared ? 25 : 30, m.scared ? 55 : 90, this.random);
        if (at && (!m.scared || Math.hypot(at[0] - m.from[0], at[1] - m.from[1]) > Math.hypot(w.x - m.from[0], w.z - m.from[1]) + 12)) m.to = at;
      }
      if (!m.to) { w.stand(dt); return; }
    }
    if (w.go(dt, m.to, m.leap > 0.3 && m.scared ? 5.2 : m.scared ? 4.6 : m.pace) || w.lost) { m.to = null; m.rest = m.scared ? 0 : this.random() < 0.35 ? 2 + this.random() * 6 : 0; }
  }

  /** What drives into them. */
  private meet(a: Actor, cars: Car[], mine: Car | null, trams: Array<{ sections: Footprint[]; speed: number }>, struck: Actor[]): void {
    if (a.doll) { for (const c of cars) { const got = a.wheels(c); if (got) this.over?.(c, got); } return; }
    const { x, z } = a.walker;
    for (const c of cars) if (Math.abs(c.speed) > HIT && inFootprint(c.foot, x, z, 0.25)) {
      a.strike(blowOf(c.foot, c.speed, x, z, true), Math.abs(c.speed) > 8 ? Infinity : 7);
      if (c === mine) struck.push(a);
      this.alarm(x, z);
      return;
    }
    for (const t of trams) if (Math.abs(t.speed) > HIT) for (const f of t.sections) if (inFootprint(f, x, z, 0.25)) { a.strike(blowOf(f, t.speed, x, z, false), Infinity); this.alarm(x, z); return; }
  }

  /** Whoever is on the phone to the police. */
  caller: Actor | null = null;

  /**
   * The police: as many as there are stars, after the player as long as one of them sees them, and round where they were
   * last seen after that. The second goes round to cut the way off. Whoever has been struck uses the baton for a while,
   * and anything that comes for them (`foe`) goes first. Returns whether any sees the player, and who has got to them.
   */
  patrol(dt: number, stars: number, feet: Vector3, now: { sees(a: Actor): boolean; foe(a: Actor): Actor | null; fend(a: Actor, foe: Actor): void; held: boolean; hidden: boolean; holder: Actor | null }): { seen: boolean; by: Actor | null } {
    const { ground, visible } = this.set;
    let seen = false, by: Actor | null = null;
    if (this.police.length < stars && this.wait <= 0.2) {
      const at = ground.somewhere(feet.x, feet.z, 32, 65, this.random);
      if (at && !visible(...at)) { const a = this.actor(this.officer, at); a.fighter = new Fighter(GRIT.police, this.random); this.police.push(a); this.last = [feet.x, feet.z]; }
    }
    this.lookout -= dt;
    for (const [i, a] of [...this.police].entries()) {
      const w = a.walker, far = a.distance(feet);
      if ((far > 110 || (!stars && far > 25)) && !visible(w.x, w.z)) { a.remove(); this.police.splice(this.police.indexOf(a), 1); continue; }
      const foe = a.helpless || a.reels > 0 ? null : now.foe(a);
      if (a.reels > 0) w.stand(dt, [feet.x, feet.z]);
      else if (foe) { if (a.distance(foe.person.root.position) > 1.2) w.go(dt, [foe.walker.x, foe.walker.z], 3, 1); else w.stand(dt, [foe.walker.x, foe.walker.z]); now.fend(a, foe); }
      else if (!a.helpless) {
        if (!stars) { a.fighter.calm(); if (w.go(dt, this.last, 1.4)) this.last = ground.somewhere(w.x, w.z, 30, 80, this.random) ?? this.last; }
        else {
          if (far < 60 && now.sees(a)) { seen = true; this.last = [feet.x, feet.z]; }
          if (a === now.holder) { if (far > 0.85) w.go(dt, [feet.x, feet.z], 1.4, 0.8); else w.stand(dt, [feet.x, feet.z]); }
          else if (a.fighter.angry > 0 && far < 6 && !now.holder) this.brawl(dt, a, feet);
          else {
            if (far < 1.35 && now.held) by ??= a;
            const [x, z] = this.last, off = Math.hypot(x - w.x, z - w.z) || 1, past: Pt = [x + ((x - this.police[0].walker.x) / off) * 2.6, z + ((z - this.police[0].walker.z) / off) * 2.6];
            const to = seen && i % 2 === 1 && far > 3 && far < 16 && ground.open(...past) ? past : this.last;
            if (w.go(dt, to, seen ? CHASE[Math.min(3, stars)] : 3.6, 0.9) && !seen) this.last = ground.somewhere(x, z, 6, 26, this.random) ?? this.last;
          }
        }
      }
      a.update(dt, !now.hidden && far < 130);
    }
    return { seen, by };
  }

  clear(): void {
    for (const a of this.police) a.remove();
    this.police.length = 0;
    this.caller = null;
  }
}
