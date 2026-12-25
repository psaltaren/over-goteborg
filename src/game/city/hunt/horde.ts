// All of them together: where they come from, what they hear, whose turn it is, what runs into them, and what has come
// off. What strikes them (a bar, a bullet, a bonnet) is told here, and here it is decided what comes of it.

import { WATER_DOWN } from '../geo';
import { Color, Matrix4, Quaternion, Vector3, type Camera, type Group } from 'three';
import { inFootprint, type Footprint } from '../aside';
import type { Pt } from '../geo';
import type { Around } from './actor';
import { blowOf } from './crowd';
import { CUTS, Dead } from './dead';
import { Effects } from './effects';
import { shot, type Capsule, type Hurt, type Part, type Sway, type Tool, type V3 } from './impact';
import { CALL, KINDS, LOOT, pick, type Kind, type Mix } from './kinds';
import type { Marks } from './marks';
import type { Ground } from './nav';
import type { Person } from './person';
import { Piece } from './pieces';
import type { HuntSounds } from './sounds';
import type { Car, Soul } from './traffic';
import type { Lesson } from './habits';
import type { Noise } from './undead';

/** What one of them was done with by. */
export type How = 'bar' | 'finish' | 'shot' | 'head' | 'car' | 'tram' | 'canal' | 'fall';

export interface Yard {
  group: Group; ground: Ground; marks: Marks; sounds: HuntSounds; around: Around;
  visible(x: number, z: number): boolean;
  light(x: number, z: number): number;
  /** Whether one there sees the player. */
  sees(a: Dead): boolean;
  /** One of the cars ran into one of them, this hard; or a wheel of it went over one. */
  ran?(car: Car, speed: number): void;
  over?(car: Car, at: { side: number; front: number }): void;
  /** One of them is done with, and by what. */
  died?(d: Dead, how: How): void;
  /** One of them called the others. */
  cried?(d: Dead): void;
}

/** What the player is to them this moment. */
/** How long the place of one killed in the streets stays empty, seconds. */
const LULL = 26;

/** `safe` behind the wheel: seen, but not to be got at. */
export interface Prey { feet: Vector3; up: boolean; safe?: boolean; sneaking: boolean; held: boolean; yaw?: number }

const TURNS = 2;
/** A thrown phone rings so long, and is heard so far. */
export const LURE = { last: 14, reach: 26 } as const;
const LIGHTS = Object.fromEntries((Object.keys(KINDS) as Kind[]).map((k) => [k, new Color(...KINDS[k].light)])) as Record<Kind, Color>, GREEN = new Color(...LOOT), DIM = new Color();
interface Lure { p: Vector3; v: Vector3; turn: number; lies: boolean; left: number; next: number }
const P = new Vector3(), Q = new Quaternion(), S = new Vector3(), M = new Matrix4();
type Tram = { sections: Footprint[]; speed: number };

export class Horde {
  readonly all: Dead[] = [];
  readonly pieces: Piece[] = [];
  readonly fx: Effects;
  /** How many there should be about; they come one by one, out of sight. */
  want = 0;
  /** They all know where the player is. */
  called = false;
  killed = 0;
  /** So far off they come from. */
  from: [number, number] = [18, 46];
  /** Where the player is headed: most of them stand that way, not behind. */
  ahead: Pt | null = null;
  /** What they have been told of how the player fights. */
  lesson: Lesson | null = null;
  /** How often other kinds than the plain come. */
  mix: Mix = {};
  /** How well they see and hear in the streets, against the usual. */
  keen = 1;
  readonly lures: Lure[] = [];
  /** Where they come from, if from somewhere in particular. */
  gates: Pt[] | null = null;
  private wait = 0;
  /** The places of those killed in the streets, and how long each stays empty: whoever stops to fight gets a breath after. */
  private gaps: number[] = [];
  private made = 0;
  private lookout = 0;
  private readonly sights = new Map<Dead, boolean>();

  constructor(readonly yard: Yard, private readonly makers: Array<() => Person>, readonly most: number, private readonly random: () => number = Math.random) {
    this.fx = new Effects(yard.group, most < 10);
  }

  get up(): Dead[] { return this.all.filter((d) => !d.dead && !d.ghost); }

  add(at: Pt, kind: Kind = 'plain'): Dead {
    const { group, ground, marks, sounds, around } = this.yard;
    const d = new Dead(group, this.makers[this.made++ % this.makers.length](), ground, marks, sounds, around, at, this.random, kind);
    this.all.push(d);
    return d;
  }

  private drop(d: Dead): void { d.remove(); this.all.splice(this.all.indexOf(d), 1); this.sights.delete(d); }

  clear(): void {
    for (const d of [...this.all]) this.drop(d);
    for (const p of this.pieces) p.remove();
    this.pieces.length = 0;
    this.fx.clear();
    this.lures.length = 0;
    this.called = false;
    this.want = 0;
    this.gaps = [];
  }

  noise(at: Pt, loud: number): void { const n: Noise = { at, loud: loud * this.keen }; for (const d of this.all) if (!d.dead && !d.ghost && d.mind.hear(n, d.walker.x, d.walker.z)) d.look = at; }

  /** Struck by something: the wounds, the fall, and what comes off. */
  strike(d: Dead, part: Part, at: V3, way: V3, force: number, push: number, tool: Tool, how: How = tool === 'shot' ? (part === 'head' ? 'head' : 'shot') : tool === 'wheels' ? 'car' : 'bar'): Hurt & { sway: Sway; phone: boolean } {
    const phone = d.lit && part === 'chest' && d.phone(P).distanceTo(S.set(...at)) < (tool === 'shot' ? 0.1 : 0.15);
    // Cut while it still stands as it stood: the piece is taken out of the pose it had.
    const cut = d.marksBloody && CUTS[part] ? CUTS[part]! : null;
    const was = d.dead, hurt = d.hit(part, at, way, force, push, tool, phone);
    if (hurt.off && cut) this.off(d, hurt.off, way, push);
    if (phone) { d.lit = false; this.fx.spark(P, { x: -way[0], y: 0.3, z: -way[2] }, 12, 2); this.yard.sounds.play('glass', P); }
    if (hurt.dead && !was) this.died(d, how);
    return { ...hurt, phone };
  }

  private died(d: Dead, how: How): void { this.killed++; this.yard.died?.(d, how); if (!this.called) this.gaps.push(LULL); d.loot = d.lit && how !== 'canal' && d.person.root.visible; d.lit = false; d.lies = Infinity; }

  /** A phone is thrown, and rings where it falls. */
  toss(from: Vector3, v: Vector3): void { if (this.lures.length > 2) this.lures.shift(); this.lures.push({ p: from.clone(), v: v.clone(), turn: 0, lies: false, left: LURE.last, next: 0.25 }); }

  private ringing(dt: number): void {
    const { ground, around, sounds } = this.yard;
    for (const l of [...this.lures]) {
      if (!l.lies) {
        const x = l.p.x, z = l.p.z;
        l.v.y -= 9.8 * dt;
        l.p.addScaledVector(l.v, dt);
        l.turn += dt * 11;
        const wet = ground.wet(l.p.x, l.p.z);
        // Off the wall, and down in front of it.
        if (!wet && !ground.open(l.p.x, l.p.z)) { l.p.x = x; l.p.z = z; l.v.x *= -0.25; l.v.z *= -0.25; }
        const floor = around.height(l.p.x, l.p.z) + 0.02;
        if (l.p.y > floor) continue;
        if (wet) { sounds.play('splash', l.p, 0.3); this.lures.splice(this.lures.indexOf(l), 1); continue; }
        l.p.y = floor;
        sounds.play('click', l.p);
        if (Math.abs(l.v.y) > 2) { l.v.y *= -0.3; l.v.x *= 0.45; l.v.z *= 0.45; } else l.lies = true;
        continue;
      }
      l.left -= dt;
      l.next -= dt;
      if (l.left <= 0) { this.lures.splice(this.lures.indexOf(l), 1); continue; }
      if (l.next > 0) continue;
      l.next = 0.8;
      sounds.play('ring', l.p, 2.2);
      for (const d of this.all) if (d.able && !d.ghost && !d.holding && d.distance(l.p) < LURE.reach) { d.mind.lure([l.p.x, l.p.z], 1.7); d.look = [l.p.x, l.p.z]; }
    }
  }

  /** One of them calls: whoever hears it comes at once, and the empty places are filled. */
  private call(caller: Dead, feet: Vector3): void {
    this.yard.sounds.play('shriek', { x: caller.walker.x, y: caller.y + 1.6, z: caller.walker.z }, 1.3);
    this.gaps = [];
    this.wait = 0;
    for (const d of this.all) if (d !== caller && d.able && !d.ghost && Math.hypot(d.walker.x - caller.walker.x, d.walker.z - caller.walker.z) < CALL.reach) d.mind.rouse([feet.x, feet.z], CALL.rush);
    this.yard.cried?.(caller);
  }

  /** Over the edge and under: gone for good. */
  private drown(d: Dead): void {
    if (!d.doll || d.sunk) { if (d.sunk && d.over > 1.6) d.over = 200; return; }
    const h = d.doll.middleOfHips, { ground, around, sounds } = this.yard;
    if (!d.drops && !ground.wet(h.x, h.z)) return;
    // The water stands a good way down.
    const top = around.height(h.x, h.z) - WATER_DOWN;
    if (h.y < top + WATER_DOWN - 0.05) d.drops = true;
    if (h.y > top + 0.1) return;
    d.sunk = true;
    const was = d.dead;
    d.wounds.dead = true;
    if (!was) this.died(d, 'canal');
    d.loot = false;
    sounds.play('splash', { x: h.x, y: top, z: h.z });
    for (let i = 0; i < 9; i++) { const a = i * 0.7; this.fx.puff({ x: h.x + Math.cos(a) * 0.3, y: top + 0.15, z: h.z + Math.sin(a) * 0.3 }, { x: Math.cos(a) * 0.9, y: 1.7 + this.random() * 1.6, z: Math.sin(a) * 0.9 }, 0.5 + this.random() * 0.4, 0.7 + this.random() * 0.4, 2.2); }
  }

  private off(d: Dead, part: Part, way: V3, push: number): void {
    const cut = CUTS[part]!, { person } = d, joint = person.bones.get(cut.joint)!;
    const v = { x: way[0] * push * 0.09, y: 1.4 + push * 0.03, z: way[2] * push * 0.09 };
    if (this.pieces.length >= (this.most < 10 ? 4 : 12)) this.pieces.shift()!.remove();
    this.pieces.push(new Piece(this.yard.group, person, cut.joint, cut.end, cut.thick, v));
    const at = joint.getWorldPosition(new Vector3());
    person.gone.add(cut.joint);
    person.lose();
    d.stumps.push({ joint: cut.joint, r: part === 'head' ? 0.062 : cut.thick * 1.05 });
    this.yard.marks.spray(at.x, at.y, at.z, { x: way[0], z: way[2] }, 34, 2.6);
    this.yard.marks.lay('splash', at.x + way[0] * 0.5, at.y, at.z + way[2] * 0.5, 0.32);
    this.yard.sounds.play('splat', at);
    d.bleeds = 2.2;
  }

  /** The first of them a shot meets. */
  shot(from: V3, way: V3, far: number): { dead: Dead; part: Part; at: V3; d: number } | null {
    let best: { dead: Dead; part: Part; at: V3; d: number } | null = null;
    for (const d of this.all) {
      const h = shot(from, way, best?.d ?? far, d.capsules());
      if (h && (!best || h.d < best.d)) best = { dead: d, ...h };
    }
    return best;
  }

  /** Those near enough to be struck by hand, with their parts. */
  near(x: number, z: number, far: number): Array<{ dead: Dead; caps: Capsule[] }> {
    return this.all.filter((d) => d.distance(P.set(x, 0, z)) < far && d.over < 20).map((dead) => ({ dead, caps: dead.capsules() }));
  }

  souls(out: Soul[]): void { for (const d of this.all) if (!d.dead && !d.doll) out.push({ x: d.walker.x, z: d.walker.z, seen: 0 }); }

  /** Returns who got hold of the player this frame. */
  update(dt: number, real: number, prey: Prey, cars: Car[], trams: Tram[], hidden: boolean, camera: Camera): { grabbed: Dead[]; winding: Dead[] } {
    const { yard, random } = this, { feet } = prey, out = { grabbed: [] as Dead[], winding: [] as Dead[] };
    this.come(dt, feet);
    this.ringing(dt);
    this.lookout -= dt;
    if (this.lookout <= 0) { this.lookout = 0.18; for (const d of this.all) if (d.able) this.sights.set(d, prey.up && d.distance(feet) < 45 && yard.sees(d)); }
    // The nearest two may come close; whoever is already at it goes on.
    const line = this.all.filter((d) => d.able).sort((a, b) => Number(b.holding || b.clutch !== null) - Number(a.holding || a.clutch !== null) || a.distance(feet) - b.distance(feet));
    // A caller keeps its distance only while there are others to send.
    const turns = new Set(line.filter((d) => !d.mind.drawn && !d.mind.keeps).slice(0, TURNS)), others = this.up.length > 2;
    for (const t of trams) if (Math.abs(t.speed) > 4 && t.sections.length) { const f = t.sections[0]; if (random() < dt * 0.6) this.noise([f.x, f.z], 13); }
    for (const d of [...this.all]) {
      const far = d.distance(feet), w = d.walker, turn = turns.has(d);
      if ((d.over > 45 && !yard.visible(w.x, w.z)) || d.over > 120 || (far > 75 && !this.gates && !d.dead && !yard.visible(w.x, w.z))) { this.drop(d); continue; }
      if (d.kind === 'caller') { d.mind.keeps = others ? [CALL.near, CALL.far] : null; if (d.calls(dt, far, prey.up && (this.sights.get(d) ?? false))) this.call(d, feet); }
      const goes = d.ghost ? this.haunt(d, feet, far) : d.able ? d.mind.think(dt, { x: w.x, z: w.z, yaw: w.yaw, player: [feet.x, feet.z], sight: this.sights.get(d) ?? false, light: yard.light(feet.x, feet.z) * this.keen, sneaking: prey.sneaking, turn, crawling: d.crawling, called: this.called && prey.up }) : null;
      if (d.mind.mood === 'hunts') d.look = [feet.x, feet.z];
      else if (d.mind.mood === 'stands') d.look = null;
      const does = prey.up && !prey.safe && !d.ghost ? d.attack(dt, far, turn && !(prey.held && !d.holding && d.crawling)) : null;
      if (does === 'grab') out.grabbed.push(d);
      else if (does === 'wind') out.winding.push(d);
      // Half of them are quick to learn: there is always one to strike at.
      d.wary = this.lesson === 'arms' && far < 4 && d.mind.own.leg === 'l';
      // Round to where the arms are not.
      if (goes && this.lesson === 'flank' && prey.yaw !== undefined && d.mind.mood === 'hunts' && !d.crawling && far > 1.4 && far < 6) {
        const sin = Math.sin(prey.yaw), cos = Math.cos(prey.yaw), dx = w.x - feet.x, dz = w.z - feet.z, ahead = (dx * sin + dz * cos) / far;
        if (ahead > -0.2) { const s = Math.sign(dx * cos - dz * sin) || 1, to: Pt = [feet.x + (cos * s * 1.7 - sin * 0.9), feet.z + (-sin * s * 1.7 - cos * 0.9)]; if (yard.ground.open(...to)) goes.to = to; }
      }
      d.move(dt, goes, [feet.x, feet.z]);
      this.meet(d, cars, trams);
      const seen = !hidden && far < 110;
      d.update(dt, seen);
      this.drown(d);
      if (d.bleeds > 0) { d.bleeds -= dt; const s = d.stumps[d.stumps.length - 1]; if (s && random() < dt * 14) { d.person.bones.get(s.joint)!.getWorldPosition(P); yard.marks.spray(P.x, P.y, P.z, { x: random() - 0.5, z: random() - 0.5 }, 4, 1.3); } }
      if (d.able && random() < dt * (d.mind.mood === 'hunts' ? 0.35 : 0.09)) yard.sounds.play('moan', { x: w.x, y: d.y + 1.5, z: w.z }, d.mind.mood === 'hunts' ? 1 : 0.6);
      if (d.lit && far < 32 && random() < dt * 0.16) yard.sounds.play('ring', { x: w.x, y: d.y + 1.2, z: w.z });
    }
    this.pile();
    for (const p of this.pieces) { const at = p.points[0]; p.update(dt, { ground: yard.around.height(at.x, at.z), open: (x, z) => yard.ground.open(x, z), boxes: p.still ? [] : yard.around.boxes() }, yard.marks, yard.sounds); if (!p.still || Math.hypot(at.x - feet.x, at.z - feet.z) > 0.42) continue; p.kick((at.x - feet.x) * 4, (at.z - feet.z) * 4); }
    this.draw(camera, hidden);
    for (const at of this.fx.update(dt, real, camera.quaternion)) yard.sounds.play('shell', at);
    return out;
  }

  private come(dt: number, feet: Vector3): void {
    this.wait -= dt;
    this.gaps = this.gaps.map((t) => t - dt).filter((t) => t > 0);
    if (this.wait > 0 || this.up.length >= Math.min(this.want, this.most) - (this.called ? 0 : this.gaps.length)) return;
    this.wait = this.gates ? 0.7 : 0.45;
    // Room is made of those who have lain there longest.
    if (this.all.length >= this.most + 6) { const old = this.all.filter((d) => d.dead).sort((a, b) => b.over - a.over)[0]; if (old && old.over > 4 && !this.yard.visible(old.walker.x, old.walker.z)) this.drop(old); else if (this.all.length >= this.most + 10 && old) this.drop(old); }
    const { ground, visible } = this.yard;
    let at: Pt | null = null;
    if (this.gates) { const g = this.gates[Math.floor(this.random() * this.gates.length)]; at = ground.somewhere(g[0], g[1], 0, 2.5, this.random) ?? g; if (this.all.some((d) => !d.dead && Math.hypot(d.walker.x - at![0], d.walker.z - at![1]) < 0.8)) return; }
    else {
      let best = -Infinity;
      for (let i = 0; i < 7; i++) {
        const p = ground.somewhere(feet.x, feet.z, this.from[0], this.from[1], this.random);
        if (!p || visible(...p)) continue;
        const a = this.ahead, far = a ? Math.hypot(a[0] - feet.x, a[1] - feet.z) : 0, d = Math.hypot(p[0] - feet.x, p[1] - feet.z);
        const score = a && far > 1 ? ((p[0] - feet.x) * (a[0] - feet.x) + (p[1] - feet.z) * (a[1] - feet.z)) / (far * d) + this.random() * 0.5 : this.random();
        if (score > best) { best = score; at = p; }
      }
    }
    const kinds = Object.keys(this.mix).length ? this.up.map((d) => d.kind) : null;
    if (at) this.add(at, kinds ? pick(this.mix, kinds, this.most < 10, this.random()) : 'plain').walker.yaw = Math.atan2(feet.x - at[0], feet.z - at[1]);
  }

  /** One of those who only stand there, before it all began: gone as soon as nobody looks. */
  private haunt(d: Dead, feet: Vector3, far: number): null {
    d.look = [feet.x, feet.z];
    d.mind.time += 1;
    if (far > 75 || (d.mind.time > 90 && far < 13 && !this.yard.visible(d.walker.x, d.walker.z))) d.over = 200;
    return null;
  }

  /** All of them at once, as when a line is cut. */
  fall(): void { for (const d of this.up) { d.wounds.dead = true; d.lit = false; if (!d.doll) d.fall({ x: Math.sin(d.walker.yaw) * 0.5, y: 0, z: Math.cos(d.walker.yaw) * 0.5, damage: 0, low: false }); d.lies = Infinity; } }

  /** Ridden into, by something light but fast. */
  bowl(d: Dead, way: V3, speed: number): void {
    const was = d.dead;
    d.strike({ x: way[0] * speed * 0.8, y: 1.3 + speed * 0.12, z: way[2] * speed * 0.8, damage: 0, low: true }, 4);
    if (d.dead && !was) this.died(d, 'car');
  }

  /** What drives into them. */
  private meet(d: Dead, cars: Car[], trams: Tram[]): void {
    if (d.doll) {
      for (const c of cars) this.under(d, c);
      if (d.dead) return;
      // Knocked down before a tram by whoever it struck first: it goes over them too.
      const h = d.doll.middleOfHips;
      for (const t of trams) if (Math.abs(t.speed) > 4) for (const f of t.sections) if (inFootprint(f, h.x, h.z, 0)) { d.wounds.dead = true; this.died(d, 'tram'); this.yard.sounds.play('crunch', h); return; }
      return;
    }
    const { x, z } = d.walker, was = d.dead;
    const run = (f: Footprint, speed: number, low: boolean) => {
      const b = blowOf(f, speed, x, z, low);
      d.strike(b, Math.abs(speed) > 7 ? Infinity : 3);
      const fast = Math.hypot(b.x, b.z) || 1, way: V3 = [b.x / fast, 0, b.z / fast];
      // At speed something comes off, and the faster the more.
      for (let odds = (fast - 4) / 7; odds > 0; odds -= 1.1) if (this.random() < odds) this.loose(d, low ? ['calf_l', 'calf_r', 'lowerarm_l', 'lowerarm_r'] : ['lowerarm_l', 'lowerarm_r', 'head'], way, fast * 5);
      if (d.dead && !was) this.died(d, low ? 'car' : 'tram');
    };
    for (const c of cars) if (Math.abs(c.speed) > 2.4 && inFootprint(c.foot, x, z, 0.25)) { run(c.foot, c.speed, true); this.yard.ran?.(c, c.speed); return; }
    for (const t of trams) if (Math.abs(t.speed) > 2.2) for (const f of t.sections) if (inFootprint(f, x, z, 0.25)) { run(f, t.speed, false); return; }
  }

  /** One of these parts torn off, if any of them is left. */
  private loose(d: Dead, parts: Part[], way: V3, push: number): void {
    const left = parts.filter((p) => d.wounds.has(p));
    if (!d.marksBloody || !left.length) return;
    const part = left[Math.floor(this.random() * left.length)];
    d.wounds.gone.add(part);
    this.off(d, part, way, push);
  }

  /** A car over one who lies there: that is the end of it, if it was not already. */
  private under(d: Dead, c: Car): void {
    const got = d.wheels(c);
    if (!got) return;
    const fast = Math.abs(c.speed), way: V3 = [c.foot.dx * Math.sign(c.speed), 0, c.foot.dz * Math.sign(c.speed)], was = d.dead;
    if (fast > 2) d.wounds.dead = true;
    if (fast > 3 && this.random() < 0.4) this.loose(d, got.head ? ['head'] : ['calf_l', 'calf_r', 'lowerarm_l', 'lowerarm_r'], way, 6 + fast * 2);
    if (d.dead && !was) this.died(d, 'car');
    this.yard.over?.(c, got);
  }

  /** Whoever flies into someone who stands takes them along. */
  private pile(): void {
    for (const a of this.all) {
      if (!a.doll || a.doll.age > 0.7 || a.doll.speed < 2.2) continue;
      const h = a.doll.middleOfHips;
      for (const b of this.all) {
        if (b === a || b.doll || b.dead || b.reels > 0.5) continue;
        const dx = b.walker.x - h.x, dz = b.walker.z - h.z, off = Math.hypot(dx, dz);
        if (off > 0.62 || off < 0.01) continue;
        b.hit('belly', [h.x, b.y + 0.9, h.z], [dx / off, 0, dz / off], 0, 16 + a.doll.speed * 7, 'wheels', false);
      }
    }
  }

  private draw(camera: Camera, hidden: boolean): void {
    const { fx } = this;
    for (const m of [fx.phones, fx.glows, fx.bags, fx.caps]) m.begin();
    if (!hidden) for (const d of this.all) {
      if (!d.person.root.visible) continue;
      d.settle();
      fx.bags.put(d.bagAt);
      if (d.phoneShown) {
        const light = d.lit ? LIGHTS[d.kind] : GREEN;
        fx.phones.put(d.phoneAt, light);
        // It rings now and then, and the light with it.
        const beat = 0.75 + 0.25 * Math.sin(performance.now() / 90 + d.mind.own.beat * 9);
        P.setFromMatrixPosition(d.phoneAt);
        S.copy(camera.position).sub(P).normalize().multiplyScalar(0.03);
        fx.glows.put(M.compose(P.add(S), Q.copy(camera.quaternion), S.setScalar((d.cry !== null ? 0.95 : 0.62) * beat)), light);
      }
      for (const s of d.stumps) { d.person.bones.get(s.joint)!.getWorldPosition(P); fx.caps.put(M.compose(P, Q.identity(), S.setScalar(s.r))); }
    }
    if (!hidden) for (const l of this.lures) {
      fx.phones.put(M.compose(l.p, Q.setFromAxisAngle(S.set(1, 0, 0), l.lies ? Math.PI / 2 : l.turn), S.setScalar(1.15)), GREEN);
      fx.glows.put(M.compose(P.copy(l.p).setY(l.p.y + 0.12), Q.copy(camera.quaternion), S.setScalar(l.lies ? 0.7 + 0.5 * Math.max(0, Math.sin((0.8 - l.next) * 16)) : 0.5)), DIM.copy(GREEN).multiplyScalar(1.6));
    }
    if (!hidden) for (const p of this.pieces) fx.caps.put(M.compose(p.stump, p.mesh.quaternion, S.setScalar(0.045)));
    for (const p of this.pieces) p.mesh.visible = !hidden;
    for (const m of [fx.phones, fx.glows, fx.bags, fx.caps]) m.end();
  }
}
