/** Animated layers driven by forecast data: Gerstner sea with Beer–Lambert bottom, rain/snow, wind streaks, cloud shadows. */
import type * as THREE_NS from 'three';
import { cloudShadowCount, precipParticles, seaLook, seabedVisibility, windStreaks, type SeaInput } from './effects';
import { PALETTE } from './palette';
import type { Quality } from './quality';
import { RADIUS, type BuiltScene } from './scene-builder';

export interface SceneLive {
  sea?: SeaInput & { depthM: number };
  precipRateX10: number;
  precipType: number;
  windMs: number;
  windFromDeg: number;
  sunProb: number;
}

const SEA_VERT = `
uniform float uTime; uniform vec4 uL[3]; uniform vec2 uD[3];
varying float vCrest; varying vec3 vPos;
void main() {
  vec3 p = position; float crest = 0.0; float amp = 0.0;
  for (int i = 0; i < 3; i++) {
    float A = uL[i].x, L = max(uL[i].y, 0.5), Q = uL[i].z;
    float k = 6.28318 / L, c = sqrt(9.81 / k);
    float f = k * (dot(uD[i], p.xz) - c * uTime);
    p.x += Q * A * uD[i].x * cos(f); p.z += Q * A * uD[i].y * cos(f); p.y += A * sin(f);
    crest += A * sin(f); amp += A;
  }
  vCrest = amp > 0.0 ? crest / amp : 0.0; vPos = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const SEA_FRAG = `
uniform vec3 uDeep; uniform vec3 uShallow; uniform float uVis; uniform float uFoam; uniform float uLight;
varying float vCrest; varying vec3 vPos;
void main() {
  vec3 col = mix(uDeep, uShallow, uVis);
  float foam = smoothstep(0.55, 0.95, vCrest) * uFoam;
  col = mix(col, vec3(0.97, 0.96, 0.92), foam);
  gl_FragColor = vec4(col * uLight, mix(0.94, 0.42, uVis) + foam * 0.3);
}`;

export function addLiveEffects(THREE: typeof THREE_NS, built: BuiltScene, live: SceneLive, quality: Exclude<Quality, '2d'>): void {
  const anim: ((t: number, dt: number) => void)[] = [];
  const toRad = Math.PI / 180;
  const windTo = (live.windFromDeg + 180) * toRad;
  const wind = new THREE.Vector2(Math.sin(windTo), -Math.cos(windTo));

  // sea: replace the flat disc with a subdivided, animated surface
  const flat = built.group.getObjectByName('water') as THREE_NS.Mesh | undefined;
  if (flat) {
    const s = live.sea ?? { cls: 'calm', swellH: 0.2, windSeaH: 0.1, periodS: 5, dirDeg: 200, clarity: 70, foam: 0, depthM: 5 };
    const look = seaLook(s);
    const g = new THREE.RingGeometry(0.5, RADIUS - 0.5, 128, quality === 'high' ? 64 : 40);
    g.rotateX(-Math.PI / 2);
    const uniforms = {
      uTime: { value: 0 },
      uL: { value: look.layers.map((l) => new THREE.Vector4(l.amplitude, l.wavelength, l.steepness, 0)) },
      uD: { value: look.layers.map((l) => new THREE.Vector2(l.dirX, l.dirZ).normalize()) },
      uDeep: { value: new THREE.Color(0x1d6f73) }, uShallow: { value: new THREE.Color(PALETTE.water).lerp(new THREE.Color(0xd8efe6), 0.35) },
      uVis: { value: seabedVisibility(s.clarity, Math.min(s.depthM, 4)) }, uFoam: { value: look.foam },
      uLight: { value: (built.group.userData['light'] as number) ?? 1 },
    };
    const sea = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, vertexShader: SEA_VERT, fragmentShader: SEA_FRAG, transparent: true, depthWrite: false }));
    sea.position.copy(flat.position);
    sea.name = 'water';
    sea.renderOrder = 2;
    flat.parent?.add(sea);
    flat.parent?.remove(flat);
    anim.push((t) => { uniforms.uTime.value = t; });
  }

  // rain or snow over the whole plate
  const pp = precipParticles(live.precipRateX10, live.precipType, quality);
  if (pp.count) {
    const pos = new Float32Array(pp.count * 3);
    for (let i = 0; i < pp.count; i++) {
      const r = Math.sqrt(Math.random()) * RADIUS, a = Math.random() * Math.PI * 2;
      pos.set([Math.cos(a) * r, Math.random() * 140, Math.sin(a) * r], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: pp.kind === 'snow' ? 0xffffff : 0x9fb6c4, size: pp.kind === 'snow' ? 1.6 : 0.9, transparent: true, opacity: pp.kind === 'snow' ? 0.95 : 0.7, depthWrite: false }));
    pts.name = pp.kind;
    built.group.add(pts);
    const fall = pp.kind === 'snow' ? 2.2 : 34;
    anim.push((_t, dt) => {
      for (let i = 0; i < pp.count; i++) {
        let y = pos[i * 3 + 1] - fall * dt;
        pos[i * 3] += wind.x * live.windMs * dt * (pp.kind === 'snow' ? 0.6 : 0.15);
        pos[i * 3 + 2] += wind.y * live.windMs * dt * (pp.kind === 'snow' ? 0.6 : 0.15);
        if (y < built.groundAt(pos[i * 3], pos[i * 3 + 2]) || pos[i * 3] ** 2 + pos[i * 3 + 2] ** 2 > RADIUS ** 2) {
          const r = Math.sqrt(Math.random()) * RADIUS, a = Math.random() * Math.PI * 2;
          pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 2] = Math.sin(a) * r; y = 140;
        }
        pos[i * 3 + 1] = y;
      }
      g.attributes['position'].needsUpdate = true;
    });
  }

  // wind streaks moving downwind, low over the ground
  const n = windStreaks(live.windMs, quality);
  if (n) {
    const seg = new Float32Array(n * 6), base = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt(Math.random()) * RADIUS, a = Math.random() * Math.PI * 2;
      base.set([Math.cos(a) * r, 3 + Math.random() * 14, Math.sin(a) * r], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(seg, 3));
    const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
    lines.name = 'wind';
    built.group.add(lines);
    const len = 4 + live.windMs * 0.8, speed = live.windMs * 2.2;
    anim.push((_t, dt) => {
      for (let i = 0; i < n; i++) {
        let x = base[i * 3] + wind.x * speed * dt, z = base[i * 3 + 2] + wind.y * speed * dt;
        if (x * x + z * z > RADIUS * RADIUS) { x = -x * 0.98; z = -z * 0.98; }
        base[i * 3] = x; base[i * 3 + 2] = z;
        const y = built.groundAt(x, z) + base[i * 3 + 1];
        seg.set([x, y, z, x - wind.x * len, y, z - wind.y * len], i * 6);
      }
      g.attributes['position'].needsUpdate = true;
    });
  }

  // cloud shadows: moving soft darkening on the terrain (works on slopes)
  const clouds = cloudShadowCount(live.sunProb);
  const terrainMesh = built.group.children[0] as THREE_NS.Mesh;
  if (clouds && terrainMesh?.material) {
    const mat = terrainMesh.material as THREE_NS.MeshLambertMaterial;
    const u = { uTime: { value: 0 }, uWind: { value: wind.clone().multiplyScalar(Math.max(2, live.windMs) * 3) }, uCloud: { value: Math.min(1, clouds / 7) } };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWorldXZ;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform float uTime; uniform vec2 uWind; uniform float uCloud; varying vec2 vWorldXZ;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
vec2 q = (vWorldXZ - uWind * uTime) / 140.0;
float c = vn(q) * 0.65 + vn(q * 2.3) * 0.35;
float shade = smoothstep(1.0 - uCloud * 0.75, 1.05 - uCloud * 0.6, c) * 0.38;
gl_FragColor.rgb *= 1.0 - shade;`);
    };
    mat.needsUpdate = true;
    anim.push((t) => { u.uTime.value = t; });
  }

  let last = 0;
  built.group.userData['animate'] = (t: number) => {
    const dt = last ? Math.min(0.1, t - last) : 0.016;
    last = t;
    for (const f of anim) f(t, dt);
  };
}
