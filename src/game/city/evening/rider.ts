// The player seen from behind, on foot and on an electric scooter, and the evening's errand (`delivery.ts`). The
// player himself is still Joel's walker (`player.ts`), with its walls and kerbs; this draws a figure where he stands,
// moves the camera out behind it, and hands him a scooter's speed instead of his feet's.

import { AdditiveBlending, BufferGeometry, CylinderGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion, Vector3, type Group, type PerspectiveCamera } from 'three';
import { MeshBuilder } from '../../gfx/builder';
import { rgb, type RGB } from '../../gfx/color';
import { drawFigure, figureMesh, paintFigure } from '../../figures';
import type { Hud } from '../../hud';
import { text } from '../../i18n/text';
import type { Physics } from '../../physics';
import type { Player } from '../../player';
import { PLACES, STREET_Y, type Pt } from '../geo';
import { clockOf, Delivery, type DeliveryEvent, START } from './delivery';
import { lit } from './light';
import { Scooter, TOP, type Turbo } from './scooter';

/** The camera: how far behind and to the side of the shoulder it stays, and how near a wall may push it. */
const CAMERA = { back: 3.3, side: 0.42, up: 1.62, room: 0.22, hide: 0.75, low: 0.35 };
/** How near a scooter one can take it. */
const REACH = 2.2;
const DECK = 0.17;
/** Under a name of its own since the errand got longer. */
const BEST_KEY = 'over-goteborg:kvall-best-centralen';

/** Where the scooters stand when the evening starts: a place, and the way each points. */
const PARKED: Array<{ at: Pt; yaw: number }> = [
  { at: [START[0] + 4, START[1] - 2.4], yaw: -1.2 },
  { at: [START[0] + 5.2, START[1] - 2.4], yaw: -1.35 },
  { at: [PLACES.Domkyrkan[0] + 3, PLACES.Domkyrkan[1]], yaw: 0.4 },
];

/** The scooter, pointing along -z as the player does at yaw 0, its wheels on y = 0. */
function scooterGeometry(): BufferGeometry {
  const b = new MeshBuilder();
  const dark = rgb(0x4a4d55), teal = rgb(0x2fd0b0);
  const box = (x: number, y0: number, y1: number, z0: number, z1: number, half: number, paint: RGB) => b.box({ x: x - half, y: y0, z: z0 }, { x: x + half, y: y1, z: z1 }, paint);
  box(0, 0.12, DECK, -0.38, 0.42, 0.085, dark);
  box(0, 0.09, 0.12, -0.36, 0.4, 0.07, teal);
  const wheel = new CylinderGeometry(0.115, 0.115, 0.055, 12);
  const m = new Matrix4();
  for (const z of [-0.5, 0.52]) b.geometry(wheel, m.makeRotationZ(Math.PI / 2).setPosition(0, 0.115, z), rgb(0x1c1d21));
  wheel.dispose();
  box(0, 0.2, 0.25, 0.36, 0.6, 0.05, dark);
  // The stem leans back to the bars.
  const stem = new CylinderGeometry(0.028, 0.034, 1.02, 8);
  b.geometry(stem, m.makeRotationX(0.13).setPosition(0, 0.66, -0.43), teal);
  stem.dispose();
  box(0, 1.13, 1.17, -0.38, -0.34, 0.25, dark);
  // Its lamps, bright enough to shine through the evening's shade.
  box(0, 0.98, 1.05, -0.45, -0.4, 0.035, [26, 24, 20]);
  box(0, 0.24, 0.28, 0.6, 0.615, 0.04, [26, 1, 0.8]);
  return b.build();
}

/** A tall soft column of light over the place to go to. */
function beaconGeometry(): BufferGeometry {
  const g = new CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0);
  const y = g.getAttribute('position'), c: number[] = [];
  for (let i = 0; i < y.count; i++) { const k = y.getY(i) > 0.5 ? 0 : 1; c.push(k, k, k); }
  g.setAttribute('color', new Float32BufferAttribute(c, 3));
  return g;
}

/** Someone else drawing the player, and steering the errand (`hunt/hunt.ts`): told each frame how the figure stands. */
export interface Stand {
  draw(dt: number, at: { x: number; y: number; z: number; yaw: number; speed: number; riding: boolean; visible: boolean }): void;
  /** Where to go, and the light over it; null for nowhere. */
  readonly target: Pt | null;
  readonly status: string;
  /** The camera is theirs while this is true. */
  readonly camera: boolean;
  /** Something other than a scooter to get on or off here: what it is called, and doing it (true if it was done). */
  readonly offer: string | null;
  use(): boolean;
}

export class Rider {
  /** Set by the hunt: then the figure, the errand and the target are its. */
  stand: Stand | null = null;
  /** Seen from behind now; not aboard a tram, nor under the street. */
  behind = false;
  scooter: Scooter | null = null;
  /** Set by the hunt: the run key then gives the scooter a burst. */
  turbo: Turbo | null = null;
  readonly delivery: Delivery;
  private readonly body: InstancedMesh;
  private readonly bodyMaterial = new MeshLambertMaterial({ color: 0xffffff });
  private readonly scooterMaterial = new MeshBasicMaterial({ vertexColors: true });
  private readonly scooters: InstancedMesh;
  private readonly spots = PARKED.map((p) => ({ x: p.at[0], y: STREET_Y, z: p.at[1], yaw: p.yaw, settled: false }));
  /** Which of them is ridden. */
  private ridden = -1;
  private readonly beacon: Mesh;
  private readonly beaconMaterial = new MeshBasicMaterial({ vertexColors: true, color: 0xffc04d, transparent: true, blending: AdditiveBlending, depthWrite: false, depthTest: false, side: DoubleSide, forceSinglePass: true, fog: false });
  private distance = CAMERA.back;
  facing: number;
  private gait = 0;
  private near = -1;
  private readonly was = new Vector3();
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly up = new Vector3(0, 1, 0);
  private readonly one = new Vector3(1, 1, 1);

  constructor(group: Group, private readonly physics: Physics, private readonly player: Player, private readonly hud: Hud) {
    let best: number | null = null;
    try { best = Number(localStorage.getItem(BEST_KEY)) || null; } catch { /* No storage. */ }
    this.delivery = new Delivery(best);
    this.body = figureMesh(1, lit(this.bodyMaterial, 'plain'));
    this.paint(false);
    this.scooters = new InstancedMesh(scooterGeometry(), lit(this.scooterMaterial, 'plain'), PARKED.length);
    this.scooters.instanceMatrix.setUsage(DynamicDrawUsage);
    this.scooters.frustumCulled = false;
    this.beacon = new Mesh(beaconGeometry(), this.beaconMaterial);
    this.beacon.frustumCulled = false;
    this.beacon.renderOrder = 6;
    this.facing = player.yaw;
    this.was.copy(player.feet);
    group.add(this.body, this.scooters, this.beacon);
  }

  /** The figure's clothes; with a parcel, a big bright box on the back. */
  private paint(parcel: boolean): void {
    paintFigure(this.body, 0, { coat: 0xd8a11c, skin: 0xd9a98a, hair: 0x2b2320, bag: 0x35c7d8, trousers: 0x27303f, shoes: 0xe8e4da, back: parcel ? 'backpack' : 'none' });
  }

  /** Steps on the scooter beside the player, or off the one ridden. */
  use(): void {
    if (this.stand?.use()) return;
    if (this.scooter) { this.stepOff(); return; }
    if (this.near < 0 || !this.behind) return;
    const spot = this.spots[this.near];
    this.ridden = this.near;
    this.scooter = new Scooter(spot.yaw, this.turbo);
    this.player.wheels = this.scooter;
    // On it where it stands, looking the way it points.
    this.player.teleport(new Vector3(spot.x, spot.y + 0.05, spot.z), spot.yaw);
  }

  stepOff(): void {
    if (!this.scooter) return;
    this.player.wheels = null;
    this.scooter = null;
    this.ridden = -1;
  }

  /** A tram rang at the player. */
  rang(): void {
    if (this.stand) return;
    this.tell(this.delivery.rang());
    if (this.scooter) this.scooter.speed = 0;
  }

  private tell(event: DeliveryEvent | null): void {
    if (!event) return;
    const d = this.delivery;
    this.paint(event === 'picked');
    if (event === 'delivered') try { localStorage.setItem(BEST_KEY, String(d.best)); } catch { /* This time only. */ }
    const say = text.kvall[event].replace('{time}', clockOf(d.took)).replace('{best}', clockOf(d.best ?? 0)).replace('{limit}', clockOf(d.left));
    this.hud.say(say, event === 'picked' ? 7 : 6);
  }

  /** What the status bar says under the place's name. */
  get status(): string {
    if (this.stand) return this.stand.status;
    const { target, state, left } = this.delivery;
    if (!target) return '';
    const meters = String(Math.round(Math.hypot(target[0] - this.player.feet.x, target[1] - this.player.feet.z) / 5) * 5);
    return (state === 'carrying' ? text.kvall.carry.replace('{left}', clockOf(left)) : text.kvall.fetch).replace('{m}', meters);
  }

  /** What the player can do here, for the prompt and the touch button. */
  get canUse(): boolean {
    return !!this.stand?.offer || this.scooter !== null || (this.behind && this.near >= 0);
  }

  /** What doing it is called. */
  get prompt(): string { return this.stand?.offer ?? (this.scooter ? text.kvall.off : text.kvall.on); }

  /** After the player has moved: the figure, the scooters, the errand and the camera. `third` for seen from behind. */
  update(dt: number, third: boolean, daylight: number): void {
    const { player } = this;
    const { feet } = player;
    this.behind = third;
    this.turbo?.update(dt, player.running && !!this.scooter && this.scooter.speed > 1.5);
    if (!third && this.scooter) this.stepOff();
    this.bodyMaterial.color.setScalar(0.07 + 0.5 * daylight);
    this.scooterMaterial.color.setScalar(0.08 + 0.7 * daylight);
    const dx = feet.x - this.was.x, dz = feet.z - this.was.z, moved = Math.hypot(dx, dz);
    this.was.copy(feet);
    // Not counted when put somewhere: only what the feet can do.
    const walked = moved < 1 ? moved : 0;
    if (this.scooter) this.facing = this.scooter.heading;
    else if (walked > 0.004) {
      const to = Math.atan2(-dx, -dz);
      const turn = Math.atan2(Math.sin(to - this.facing), Math.cos(to - this.facing));
      this.facing += turn * (1 - Math.exp(-dt * 12));
    }
    this.gait += walked * (player.running ? 0.42 : 0.62);
    const walking = !this.scooter && walked > 0.004;
    if (this.ridden >= 0) Object.assign(this.spots[this.ridden], { x: feet.x, y: feet.y, z: feet.z, yaw: this.facing, settled: true });
    this.near = -1;
    let nearest = REACH;
    this.spots.forEach((s, i) => {
      const d = Math.hypot(s.x - feet.x, s.z - feet.z);
      // Set down on whatever is under it, once its square is built.
      if (!s.settled && d < 60) { s.y = this.groundAt(s.x, s.z); s.settled = true; }
      if (d < nearest && i !== this.ridden) { nearest = d; this.near = i; }
      this.m.compose(new Vector3(s.x, s.y, s.z), this.q.setFromAxisAngle(this.up, s.yaw), this.one);
      this.scooters.setMatrixAt(i, this.m);
    });
    this.scooters.instanceMatrix.needsUpdate = true;
    this.hud.setBehind(third);
    if (third && !this.stand?.camera) this.follow(dt, player.camera);
    this.body.visible = !this.stand && third && this.distance > CAMERA.hide;
    this.scooters.visible = third;
    if (this.body.visible) {
      // A figure faces +z at yaw 0, the player -z.
      drawFigure(this.body, 0, { x: feet.x, y: feet.y + (this.scooter ? DECK : 0), z: feet.z, yaw: this.facing + Math.PI, walking, running: player.running && walking, arm: this.scooter ? 'pray' : undefined, look: 0, scale: 1 }, this.gait);
      this.body.instanceMatrix.needsUpdate = true;
    }
    if (this.stand) {
      this.stand.draw(dt, { x: feet.x, y: feet.y + (this.scooter ? DECK : 0), z: feet.z, yaw: this.facing + Math.PI, speed: dt > 0 && walking ? walked / dt : 0, riding: this.scooter !== null, visible: third && (this.stand.camera || this.distance > CAMERA.hide) });
      this.showTarget(third);
      return;
    }
    // The clock runs on aboard a tram, a fair way to go; under the street nothing is met.
    const met = feet.y > STREET_Y - 3 ? feet : { x: Infinity, z: Infinity };
    this.tell(this.delivery.update(dt, met.x, met.z));
    this.showTarget(third);
  }

  /** The height of the ground at a place (the street's, if nothing is built there). */
  groundAt(x: number, z: number): number {
    const ray = new this.physics.R.Ray({ x, y: STREET_Y + 1.8, z }, { x: 0, y: -1, z: 0 });
    const hit = this.physics.world.castRay(ray, 3, true, undefined, undefined, this.player.collider);
    return hit ? STREET_Y + 1.8 - hit.timeOfImpact : STREET_Y;
  }

  /** Puts the camera out behind the shoulder, as far as the walls let it. In at once, out again gently. */
  private follow(dt: number, camera: PerspectiveCamera): void {
    const { player } = this;
    // Left behind a little by a burst.
    const far = CAMERA.back + Math.max(0, (this.scooter?.speed ?? 0) - TOP) * 0.2;
    const pitch = Math.max(-1.1, Math.min(0.75, player.pitch - 0.1));
    const [sin, cos] = [Math.sin(player.yaw), Math.cos(player.yaw)];
    const from = { x: player.feet.x, y: player.feet.y + CAMERA.up, z: player.feet.z };
    const out = { x: sin * Math.cos(pitch) * far + cos * CAMERA.side, y: -Math.sin(pitch) * far + 0.12, z: cos * Math.cos(pitch) * far - sin * CAMERA.side };
    const length = Math.hypot(out.x, out.y, out.z);
    const dir = { x: out.x / length, y: out.y / length, z: out.z / length };
    const hit = this.physics.world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, dir, new this.physics.R.Ball(CAMERA.room), 0, length, true, undefined, undefined, player.collider);
    const room = hit ? Math.max(0.05, hit.time_of_impact) : length;
    this.distance = room < this.distance ? room : this.distance + (room - this.distance) * (1 - Math.exp(-dt * 5));
    camera.position.set(from.x + dir.x * this.distance, Math.max(player.feet.y + CAMERA.low, from.y + dir.y * this.distance), from.z + dir.z * this.distance);
    camera.rotation.set(pitch, player.yaw, 0);
  }

  private showTarget(third: boolean): void {
    const target = this.stand ? this.stand.target : this.delivery.target, { state } = this.delivery;
    this.beacon.visible = third && target !== null;
    if (!target) return;
    const { feet } = this.player;
    const dx = target[0] - feet.x, dz = target[1] - feet.z, d = Math.hypot(dx, dz);
    // On foot after someone else's errand it goes out as one comes up to it: from inside it lay over the whole picture.
    // Far off it is drawn nearer, within what the camera sees, and as wide as it would look.
    const k = Math.min(1, 240 / Math.max(1, d));
    this.beacon.position.set(feet.x + dx * k, STREET_Y, feet.z + dz * k);
    const wide = d < 30 ? 0.9 : 0.9 + Math.min(2.2, (d - 30) * 0.012);
    this.beacon.scale.set(wide, d < 30 ? 6 + d : 46, wide);
    this.beaconMaterial.color.setHex(state === 'carrying' ? 0x4de0ff : 0xffb040).multiplyScalar(this.stand ? 0.11 * Math.min(1, Math.max(0, (d - 2.5) / 9)) : 0.24);
  }
}
