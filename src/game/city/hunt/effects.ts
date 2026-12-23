// Small things in great numbers, each kind in one piece for the graphics card: the phones and their light, the bags,
// the caps on stumps, sparks, spent shells, and the marks a bullet leaves.

import { AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, OctahedronGeometry, PlaneGeometry, Quaternion, Sprite, SpriteMaterial, Vector3, type Group, type Material } from 'three';
import { bag } from './things';
import { dressed } from './person';

const C = new Color();
const HIDE = new Matrix4().makeScale(0, 0, 0), M = new Matrix4(), Q = new Quaternion(), S = new Vector3(), P = new Vector3(), UP = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);

export class Many {
  readonly mesh: InstancedMesh;
  private n = 0;
  constructor(group: Group, geometry: BufferGeometry, material: Material, private readonly most: number, order = 0) {
    this.mesh = new InstancedMesh(geometry, material, most);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.count = 0;
    this.mesh.visible = false;
    group.add(this.mesh);
  }
  begin(): void { this.n = 0; }
  put(m: Matrix4, colour?: Color): void { if (this.n >= this.most) return; if (colour) this.mesh.setColorAt(this.n, colour); this.mesh.setMatrixAt(this.n++, m); }
  end(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (!this.n) return; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
}

const glow = (): CanvasTexture => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.2, 'rgba(255,255,255,.4)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
};
/** A hole, and the cracks round it. */
const hole = (): CanvasTexture => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.strokeStyle = 'rgba(205,215,225,.6)';
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + (i % 3) * 0.2, r = 14 + ((i * 7) % 15); g.beginPath(); g.moveTo(32, 32); g.lineTo(32 + Math.cos(a) * r * 0.5, 32 + Math.sin(a + 0.15) * r * 0.5); g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); g.stroke(); }
  g.fillStyle = 'rgba(120,120,120,.55)'; g.beginPath(); g.arc(32, 32, 7.5, 0, 7); g.fill();
  g.fillStyle = '#050505'; g.beginPath(); g.arc(32, 32, 4.5, 0, 7); g.fill();
  return new CanvasTexture(c);
};

interface Spark { p: Vector3; v: Vector3; age: number; life: number; size: number }
interface Puff { p: Vector3; v: Vector3; age: number; life: number; size: number; much: number }
interface Shell { p: Vector3; v: Vector3; turn: number; floor: number; age: number; rung: boolean }

export class Effects {
  readonly phones: Many;
  readonly glows: Many;
  readonly bags: Many;
  readonly caps: Many;
  private readonly sparks: Many;
  private readonly shells: Many;
  private readonly holes: Many;
  private readonly smoke: Many;
  private readonly puffs: Puff[] = [];
  private readonly flash: Sprite;
  private readonly flying: Spark[] = [];
  private readonly spent: Shell[] = [];
  private readonly shotAt: Matrix4[] = [];
  private flashing = 0;

  constructor(group: Group, few: boolean) {
    const add = (color: Color) => new MeshBasicMaterial({ map: light, color, blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false });
    const light = glow(), n = few ? 8 : 18;
    this.phones = new Many(group, new BoxGeometry(0.074, 0.15, 0.011), new MeshBasicMaterial({ fog: false }), n + 3);
    this.glows = new Many(group, new PlaneGeometry(1, 1), add(new Color(0.2, 0.29, 0.34)), n + 3, 5);
    this.bags = new Many(group, bag().geometry, dressed(new MeshBasicMaterial({ vertexColors: true })), n);
    this.caps = new Many(group, new OctahedronGeometry(1, 2), dressed(new MeshBasicMaterial({ color: 0x4a0808 })), 40);
    this.sparks = new Many(group, new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: new Color(1, 0.72, 0.35), fog: false }), 60);
    this.shells = new Many(group, new CylinderGeometry(0.005, 0.005, 0.02, 6), dressed(new MeshBasicMaterial({ color: 0xc89a3c })), 24);
    this.holes = new Many(group, new PlaneGeometry(0.16, 0.16), new MeshBasicMaterial({ map: hole(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 }), 24, 3);
    this.smoke = new Many(group, new PlaneGeometry(1, 1), add(new Color(1, 1, 1)), few ? 14 : 30, 6);
    for (const m of [this.smoke, this.phones, this.glows]) m.mesh.setColorAt(0, C.set(0));
    this.flash = new Sprite(new SpriteMaterial({ map: light, color: new Color(1.6, 1.1, 0.55), blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    this.flash.visible = false;
    group.add(this.flash);
  }

  /** Sparks off stone or iron, away from it. */
  spark(at: { x: number; y: number; z: number }, off: { x: number; y: number; z: number }, count: number, fast = 3): void {
    for (let i = 0; i < count && this.flying.length < 60; i++) this.flying.push({
      p: new Vector3(at.x, at.y, at.z), v: new Vector3(off.x + (Math.random() - 0.5) * 1.3, off.y + Math.random() * 0.9, off.z + (Math.random() - 0.5) * 1.3).multiplyScalar(fast * (0.4 + Math.random())),
      age: 0, life: 0.18 + Math.random() * 0.3, size: 0.004 + Math.random() * 0.005,
    });
  }

  /** A puff of smoke, steam or spray, that grows and thins out. */
  puff(at: { x: number; y: number; z: number }, v: { x: number; y: number; z: number }, size = 0.5, life = 1.6, much = 1): void {
    if (this.puffs.length >= 30) this.puffs.shift();
    this.puffs.push({ p: new Vector3(at.x, at.y, at.z), v: new Vector3(v.x, v.y, v.z), age: 0, life, size, much });
  }

  shell(at: Vector3, v: Vector3, floor: number): void { if (this.spent.length >= 24) this.spent.shift(); this.spent.push({ p: at.clone(), v: v.clone(), turn: Math.random() * 6, floor, age: 0, rung: false }); }

  mark(at: Vector3, normal: Vector3): void {
    if (this.shotAt.length >= 24) this.shotAt.shift();
    this.shotAt.push(new Matrix4().compose(P.copy(at).addScaledVector(normal, 0.006), Q.setFromUnitVectors(Z, normal), S.setScalar(0.8 + Math.random() * 0.5)));
  }

  fire(at: Vector3): void { this.flash.position.copy(at); this.flashing = 0.05; this.flash.scale.setScalar(0.42 + Math.random() * 0.25); this.flash.material.rotation = Math.random() * 6; }

  /** Returns the shells that rang on the ground this frame. */
  update(dt: number, real: number, facing?: Quaternion): Vector3[] {
    const rang: Vector3[] = [];
    this.flashing -= real;
    this.flash.visible = this.flashing > 0;
    this.sparks.begin();
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const s = this.flying[i];
      s.age += dt;
      if (s.age > s.life) { this.flying.splice(i, 1); continue; }
      s.v.y -= 9.8 * dt;
      s.p.addScaledVector(s.v, dt);
      const fast = s.v.length();
      this.sparks.put(M.compose(s.p, Q.setFromUnitVectors(UP, P.copy(s.v).divideScalar(fast || 1)), S.set(s.size, s.size + fast * 0.012, s.size)));
    }
    this.sparks.end();
    this.smoke.begin();
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const s = this.puffs[i], k = (s.age += dt) / s.life;
      if (k >= 1) { this.puffs.splice(i, 1); continue; }
      s.p.addScaledVector(s.v, dt);
      s.v.multiplyScalar(1 - dt * 0.8);
      this.smoke.put(M.compose(s.p, facing ?? Q.identity(), S.setScalar(s.size * (0.6 + k * 1.8))), C.setScalar(0.09 * s.much * Math.sin(Math.PI * Math.min(1, k * 0.85 + 0.15))));
    }
    this.smoke.end();
    this.shells.begin();
    for (const c of this.spent) {
      c.age += dt;
      if (c.p.y > c.floor + 0.006 || c.v.y > 0) {
        c.v.y -= 9.8 * dt;
        c.p.addScaledVector(c.v, dt);
        c.turn += dt * 22;
        if (c.p.y < c.floor + 0.006) { c.p.y = c.floor + 0.006; if (!c.rung) { c.rung = true; rang.push(c.p); } if (c.v.y < -0.8) { c.v.y *= -0.35; c.v.x *= 0.5; c.v.z *= 0.5; } else c.v.set(0, 0, 0); }
      }
      this.shells.put(M.compose(c.p, Q.setFromAxisAngle(Z, Math.PI / 2 + (c.v.lengthSq() ? c.turn : 0)), S.setScalar(1)));
    }
    this.shells.end();
    this.holes.begin();
    for (const m of this.shotAt) this.holes.put(m);
    this.holes.end();
    return rang;
  }

  clear(): void { this.flying.length = this.spent.length = this.shotAt.length = this.puffs.length = 0; for (const m of [this.phones, this.glows, this.bags, this.caps]) { m.begin(); m.put(HIDE); m.end(); } }
}
