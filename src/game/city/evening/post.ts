// The evening's picture: the frame is drawn once into a target of its own, and one pass over it adds what the wet
// street mirrors, the glow round the lamps and the signs, and the film's look. The mirror is found in the picture
// itself (a ray from each wet spot, followed through the depth it was drawn with), so the city is never drawn twice:
// a wet square costs one draw call more than a dry one. What lies outside the picture mirrors the sky.

import { Color, DepthStencilFormat, DepthTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NoBlending, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, UnsignedInt248Type, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget, type PerspectiveCamera, type WebGLRenderer } from 'three';
import { uniforms as light } from './light';
import { STREET_Y } from '../geo';
import { AIR } from './style';

const FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tScene;
uniform sampler2D tDepth;
uniform mat4 uProj;
uniform mat4 uProjInv;
uniform mat4 uCam;
uniform vec3 uEye;
uniform vec2 uSize;
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform vec2 uFog;
uniform float uEvening;
uniform float uWet;
uniform float uTime;
uniform float uStill;
uniform float uIndoor;
#ifdef MIST
uniform sampler2D uLightMap;
uniform vec3 uLightAt;
#endif

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** A steady, even scatter over neighbouring pixels. */
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

vec3 viewAt(vec2 uv) {
  vec4 p = uProjInv * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}

#ifdef MIST
/** The rain in the air where the lamps light it: their light gathered along the way to what is seen. */
vec3 mist(vec3 to, float far, float jitter) {
  float end = min(far, 58.0), piece = end / float(MIST);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < MIST; i++) {
    vec3 p = uEye + to * piece * (float(i) + jitter);
    vec2 at = (p.xz - uLightAt.xy) * uLightAt.z, edge = min(at, 1.0 - at);
    vec3 m = texture2D(uLightMap, clamp(at, 0.0, 1.0)).rgb;
    float up = max(0.0, p.y - STREET);
    sum += m * m * smoothstep(0.0, 0.06, min(edge.x, edge.y)) * smoothstep(9.5, 2.5, up);
  }
  sum *= piece;
  return sum / (1.0 + dot(sum, vec3(0.05)));
}
#endif

/** What a ray from the wet ground meets, in the camera's frame. */
vec3 mirrored(vec3 from, vec3 dir, vec3 sky, float rough, float jitter) {
  float t = 0.25 * (1.0 + jitter * 0.3), before = 0.0;
  for (int i = 0; i < STEPS; i++) {
    vec3 p = from + dir * t;
    if (p.z > -0.1) break;
    vec4 c = uProj * vec4(p, 1.0);
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y > 1.0 || uv.y < 0.0) break;
    float behind = viewAt(uv).z - p.z;
    if (behind > 0.0 && behind < 0.6 + (t - before) * 1.6) {
      float a = before, b = t;
      for (int k = 0; k < 4; k++) {
        float m = (a + b) * 0.5;
        vec3 q = from + dir * m;
        vec4 d = uProj * vec4(q, 1.0);
        uv = d.xy / d.w * 0.5 + 0.5;
        if (viewAt(uv).z > q.z) b = m; else a = m;
      }
      float edge = smoothstep(0.0, 0.1, uv.x) * smoothstep(0.0, 0.1, 1.0 - uv.x) * smoothstep(0.0, 0.12, 1.0 - uv.y);
      vec3 hit = textureLod(tScene, uv, clamp(log2(1.0 + b * rough), 0.0, 4.0)).rgb;
      return mix(sky, hit, edge);
    }
    before = t;
    t *= GROW;
  }
  return sky;
}

void main() {
  vec4 scene = texture2D(tScene, vUv);
  vec3 colour = scene.rgb;
  float gloss = 1.0 - scene.a;
#ifdef GRIM
  // The lens is set for the near street: what is far off goes soft, and nothing near smears into it.
  float away = -viewAt(vUv).z, soft = smoothstep(38.0, 130.0, away);
  if (soft > 0.02) {
    vec3 sum = colour;
    float n = 1.0, turnBy = grain(gl_FragCoord.xy + 3.0) * 6.2832;
    for (int i = 0; i < 7; i++) {
      float w = turnBy + float(i) * 2.399;
      vec2 o = vUv + vec2(cos(w), sin(w)) * sqrt(float(i) + 0.7) * 1.15 * soft * uSize.y / 720.0 / uSize;
      if (-viewAt(o).z < away * 0.6) continue;
      sum += min(textureLod(tScene, o, soft).rgb, 5.0);
      n += 1.0;
    }
    colour = sum / n;
  }
#endif
#ifdef GRIM
  // Darker where things stand close: under the cars, along the walls, in the corners.
  vec3 here = viewAt(vUv);
  float deep = -here.z;
  if (deep < 70.0) {
    vec3 face = normalize(cross(dFdx(here), dFdy(here)));
    float a = grain(gl_FragCoord.xy) * 6.2832, shut = 0.0;
    for (int i = 0; i < 9; i++) {
      float r = (float(i) + 0.6) / 9.0, w = a + float(i) * 2.399;
      vec2 o = vec2(cos(w), sin(w)) * r * 0.75 * vec2(uProj[0][0], uProj[1][1]) * 0.5 / max(deep, 0.6);
      vec3 d = viewAt(vUv + o) - here;
      float l = length(d);
      shut += max(0.0, dot(d, face) / (l + 1e-4) - 0.12) * smoothstep(1.5, 0.3, l);
    }
    colour *= 1.0 - min(0.72, shut / 9.0 * 1.9) * smoothstep(70.0, 40.0, deep);
  }
#endif
  if (gloss > 0.02) {
    vec3 at = viewAt(vUv);
    vec3 world = mat3(uCam) * at + uEye;
    float far = length(at);
    float g = grain(gl_FragCoord.xy);
    // The water's own unrest: small ripples, and rings where the drops fall.
    float t = uTime * uStill;
    vec2 q = world.xz;
    float near = 1.0 / (1.0 + far * 0.06);
    vec2 slope = vec2(noise(q * 2.7 + t * 0.7) - 0.5, noise(q * 2.7 + 31.0 - t * 0.6) - 0.5) * 0.045 * near;
    slope += vec2(noise(q * 11.0 + t * 2.0) - 0.5, noise(q * 11.0 + 17.0 - t * 1.7) - 0.5) * 0.04 * near * near;
    vec2 drop = floor(q * 2.2);
    float seed = hash(drop);
    float age = fract(t * 0.9 + seed * 7.0);
    vec2 away = fract(q * 2.2) - 0.5 - (vec2(hash(drop + 3.0), hash(drop + 9.0)) - 0.5) * 0.5;
    float ring = length(away);
    slope += normalize(away + 1e-4) * sin((ring - age * 0.45) * 60.0) * smoothstep(0.09, 0.0, abs(ring - age * 0.45)) * (1.0 - age) * 0.09 * uWet * uStill * near * near;
    vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
    vec3 dir = normalize(world - uEye);
    vec3 r = reflect(dir, n);
    // Rough stone smears what it mirrors, up and down most of all.
    float rough = mix(0.5, 0.05, gloss);
    r.y = abs(r.y) * (1.0 + (g - 0.5) * rough * 1.1) + 0.004;
    r = normalize(r);
    vec3 sky = mix(uHorizon, uZenith, pow(clamp(r.y, 0.0, 1.0), 0.6));
    vec3 seen = mirrored(at, transpose(mat3(uCam)) * r, sky, rough, g);
    float graze = 1.0 - clamp(-dir.y, 0.0, 1.0);
    float much = gloss * mix(0.16, 0.95, graze * graze * graze);
    float fog = smoothstep(uFog.x, uFog.y, far);
    colour = mix(colour, seen, much * (1.0 - fog));
  }
#ifdef MIST
  {
    vec3 to = viewAt(vUv);
    float far = length(to);
    colour += mist(mat3(uCam) * (to / far), far, grain(gl_FragCoord.xy + 7.0)) * 0.034 * uWet * uEvening;
  }
#endif
  float print = uEvening;
#ifdef GRADE
  print = max(uEvening, uIndoor);
  // Half the lamps are out: what shines by itself keeps its light, the rest falls away toward the walls.
  if (uIndoor > 0.0) {
    float lit = max(colour.r, max(colour.g, colour.b));
    colour *= mix(1.0, mix(0.48, 1.0, smoothstep(0.55, 1.0, lit)) * mix(1.0, 0.55, smoothstep(5.0, 32.0, length(viewAt(vUv)))), uIndoor);
  }
#endif
  // The glow: the picture itself, blurred wide, a few taps at each size so its blocks do not show.
  vec3 glow = vec3(0.0);
  float spin = grain(gl_FragCoord.xy + 5.0) * 6.2832;
  mat2 turn = mat2(cos(spin), sin(spin), -sin(spin), cos(spin));
  for (int l = 3; l <= BLOOM; l++) {
    vec2 px = exp2(float(l)) / uSize * 0.7;
    vec3 sum = vec3(0.0);
    for (int k = 0; k < 4; k++) {
      vec2 o = turn * vec2(k == 0 ? 1.0 : k == 1 ? -1.0 : 0.0, k == 2 ? 1.0 : k == 3 ? -1.0 : 0.0);
      sum += min(textureLod(tScene, vUv + o * px, float(l)).rgb, 4.0);
    }
    glow += sum * 0.25;
  }
  glow /= float(BLOOM - 2);
  vec3 bright = max(glow - 0.10, 0.0);
#ifdef GRADE
  // Light that has gone through the film and come back: warmer than what it came from.
  bright *= vec3(1.18, 0.92, 0.74);
#endif
  colour += bright * 0.62 * uEvening;
#ifdef GRADE
  colour += max(glow - 0.42, 0.0) * 0.5 * uIndoor;
#endif
  // The film: a soft shoulder, a touch more colour, darker corners.
  vec3 film = colour * (0.75 + colour * 0.35) / (1.0 + colour * 0.42 + 0.02);
  film = mix(vec3(dot(film, vec3(0.2126, 0.7152, 0.0722))), film, 1.16);
#ifdef GRADE
  // A night film's print: black blacks, cold in the shadows, the lamps amber, and little colour besides.
  float tone = dot(film, vec3(0.2126, 0.7152, 0.0722));
  film = mix(vec3(tone), film, GRADE);
  film *= mix(vec3(0.80, 0.98, 1.16), vec3(1.18, 0.99, 0.72), smoothstep(0.012, 0.22, tone));
  film *= mix(0.80, 1.48, smoothstep(0.0, 0.10, tone));
#endif
#ifdef GRIM
  // Fast stock: grain.
  float grey = dot(film, vec3(0.2126, 0.7152, 0.0722));
  film *= 1.0 + (hash(gl_FragCoord.xy * 0.71 + fract(uTime) * 91.0) - 0.5) * 0.16 * uStill;
#endif
  vec2 c = vUv - 0.5;
#ifdef GRADE
  film *= 1.0 - dot(c, c) * 0.95;
#else
  film *= 1.0 - dot(c, c) * 0.55;
#endif
  colour = mix(colour, film * 1.28, print);
  colour += (grain(gl_FragCoord.xy + 11.0) - 0.5) / 255.0;
  gl_FragColor = vec4(max(colour, 0.0), 1.0);
  #include <colorspace_fragment>
}`;

export class EveningPost {
  private readonly target: WebGLRenderTarget;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: ShaderMaterial;
  private readonly size = new Vector2();

  /**
   * @param phone a phone's lighter version: fewer steps along the mirrored ray, a smaller glow.
   * @param grim the hunt's own, not on phones: shut corners, a lens, grain. @param hunt the hunt's print and lit rain.
   */
  constructor(phone: boolean, grim = false, hunt = false) {
    this.target = new WebGLRenderTarget(4, 4, {
      type: HalfFloatType, samples: phone ? 2 : 4, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, stencilBuffer: hunt,
    });
    // The hunt's shadows keep count in a stencil, beside the depth.
    this.target.depthTexture = hunt ? new DepthTexture(4, 4, UnsignedInt248Type) : new DepthTexture(4, 4, UnsignedIntType);
    if (hunt) this.target.depthTexture.format = DepthStencilFormat;
    this.material = new ShaderMaterial({
      name: 'evening',
      defines: {
        ...(phone ? { STEPS: 14, GROW: '1.55', BLOOM: 5 } : { STEPS: 26, GROW: '1.275', BLOOM: 6 }),
        ...(grim ? { GRIM: 1 } : {}), ...(hunt ? { GRADE: phone ? '0.62' : '0.80', MIST: phone ? 4 : 12, STREET: STREET_Y.toFixed(1) } : {}),
      },
      vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: FRAGMENT,
      uniforms: {
        tScene: { value: this.target.texture }, tDepth: { value: this.target.depthTexture },
        uProj: { value: new Matrix4() }, uProjInv: { value: new Matrix4() }, uCam: { value: new Matrix4() }, uEye: { value: new Vector3() },
        uSize: { value: this.size }, uZenith: { value: new Color(AIR.zenith) }, uFog: { value: new Vector2() }, uStill: { value: 1 },
        uHorizon: light.uHorizon, uEvening: light.uEvening, uWet: light.uWet, uTime: light.uTime, uIndoor: light.uIndoor,
        uLightMap: light.uLightMap, uLightAt: light.uLightAt,
      },
      blending: NoBlending, depthTest: false, depthWrite: false,
    });
    const quad = new Mesh(new PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  /** The sky overhead, as the mirror needs it, and whether the water lies still (less motion asked for). */
  sky(zenith: { r: number; g: number; b: number }, still: boolean): void {
    this.material.uniforms.uZenith.value = zenith;
    this.material.uniforms.uStill.value = still ? 0 : 1;
  }

  /** Draws the frame. Its draw calls are counted together, the city's and this one's. */
  render(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, fog: { near: number; far: number }): void {
    renderer.getDrawingBufferSize(this.size);
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) this.target.setSize(this.size.x, this.size.y);
    const u = this.material.uniforms;
    const auto = renderer.info.autoReset;
    renderer.info.autoReset = false;
    renderer.info.reset();
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    u.uProj.value.copy(camera.projectionMatrix);
    u.uProjInv.value.copy(camera.projectionMatrixInverse);
    u.uCam.value.copy(camera.matrixWorld);
    u.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    u.uFog.value.set(fog.near, fog.far);
    renderer.render(this.scene, this.camera);
    renderer.info.autoReset = auto;
  }

  dispose(): void {
    this.target.depthTexture?.dispose();
    this.target.dispose();
    this.material.dispose();
  }
}
