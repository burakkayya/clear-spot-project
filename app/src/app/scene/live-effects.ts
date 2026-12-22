/** Animated layers driven by forecast data: Gerstner sea with Beer–Lambert bottom, rain/snow, wind streaks, cloud shadows. */
import type * as THREE_NS from 'three';
import { cloudShadowCount, flowAt, precipParticles, seaLook, seabedVisibility, sunShafts, windStreaks, type Obstacle, type SeaInput } from './effects';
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
uniform vec3 uDeep; uniform vec3 uShallow; uniform float uVis; uniform float uFoam; uniform float uLight; uniform float uTime; uniform float uSun;
varying float vCrest; varying vec3 vPos;
float hs(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }
// a thin bright line wherever two drifting swell fields meet: an irregular net, never a grid
float ridge(vec2 p, float t) { return 1.0 - abs(vns(p + t) + vns(p * 1.9 - t * 0.7 + 7.0) * 0.5 - 0.75) * 2.0; }
void main() {
  vec3 col = mix(uDeep, uShallow, uVis);
  // sunlit caustics on clear water: a bright, slowly shifting net
  float net = ridge(vPos.xz * 0.045, uTime * 0.12);
  col += vec3(0.85, 1.0, 0.95) * smoothstep(0.86, 1.0, net) * uVis * uSun * 0.16;
  // deeper blue in broad, slow patches so the water has depth
  col = mix(col, uDeep, 0.35 * vns(vPos.xz * 0.014 + uTime * 0.02));
  float foam = smoothstep(0.55, 0.95, vCrest) * uFoam;
  col = mix(col, vec3(0.97, 0.96, 0.92), foam);
  col *= mix(vec3(0.45, 0.75, 1.7), vec3(1.0), smoothstep(0.15, 0.6, uLight)); // moonlight is blue
  gl_FragColor = vec4(col * uLight, mix(0.96, 0.78, uVis) + foam * 0.3);
  #include <colorspace_fragment>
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
      // clear water is bright turquoise over the seabed; murky water turns green-grey and opaque
      uDeep: { value: new THREE.Color(0x0f6f9c).lerp(new THREE.Color(0x4b6a52), 1 - s.clarity / 100) },
      uShallow: { value: new THREE.Color(0x2fc4e0).lerp(new THREE.Color(0x9aa77e), 1 - s.clarity / 100) },
      uSun: { value: live.sunProb }, 
      uVis: { value: seabedVisibility(s.clarity, Math.min(s.depthM, 2.5)) }, uFoam: { value: look.foam },
      uLight: { value: (built.group.userData['light'] as number) ?? 1 },
    };
    const sea = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, vertexShader: SEA_VERT, fragmentShader: SEA_FRAG, transparent: true, depthWrite: false }));
    sea.position.copy(flat.position);
    sea.name = 'water';
    sea.renderOrder = 2;
    flat.parent?.add(sea);
    flat.parent?.remove(flat);
    anim.push((t) => {
      uniforms.uTime.value = t;
      uniforms.uLight.value = (built.group.userData['light'] as number) ?? 1;
      uniforms.uSun.value = built.sunElevation > 0 ? live.sunProb : 0;
    });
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
    // each trail is a chain of short pieces that fades out behind its head
    const K = 7, seg = new Float32Array(n * K * 6), fade = new Float32Array(n * K * 8).fill(1), base = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt(Math.random()) * RADIUS, a = Math.random() * Math.PI * 2;
      base.set([Math.cos(a) * r, 3 + Math.random() * 14, Math.sin(a) * r], i * 3);
    }
    const g = new THREE.BufferGeometry();
    for (let i = 0; i < n * K; i++) { const k = i % K; fade[i * 8 + 3] = (1 - k / K) ** 1.5; fade[i * 8 + 7] = (1 - (k + 1) / K) ** 1.5; }
    g.setAttribute('position', new THREE.BufferAttribute(seg, 3));
    g.setAttribute('color', new THREE.BufferAttribute(fade, 4));
    const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false }));
    lines.name = 'wind';
    built.group.add(lines);
    const len = 26 + live.windMs * 4, speed = live.windMs * 2.2;
    // buildings in 40 m cells, so each streak only checks its neighbours
    const cells = new Map<string, Obstacle[]>();
    for (const o of built.obstacles) {
      const k = `${Math.floor(o.x / 40)},${Math.floor(o.z / 40)}`;
      (cells.get(k) ?? cells.set(k, []).get(k)!).push(o);
    }
    const near = (x: number, z: number) => {
      const cx = Math.floor(x / 40), cz = Math.floor(z / 40), out: Obstacle[] = [];
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = cells.get(`${cx + a},${cz + b}`); if (l) out.push(...l); }
      return out;
    };
    const w2 = { x: wind.x, z: wind.y };
    anim.push((_t, dt) => {
      for (let i = 0; i < n; i++) {
        const f = flowAt(base[i * 3], base[i * 3 + 2], w2, near(base[i * 3], base[i * 3 + 2]));
        const v = speed * f.speed * (f.inside ? 2 : 1);
        let x = base[i * 3] + f.x * v * dt, z = base[i * 3 + 2] + f.z * v * dt;
        if (x * x + z * z > RADIUS * RADIUS) { x = -x * 0.98; z = -z * 0.98; }
        base[i * 3] = x; base[i * 3 + 2] = z;
        const y = built.groundAt(x, z) + base[i * 3 + 1];
        const l = len * (0.4 + 0.6 * f.speed);
        for (let k = 0; k < K; k++) { const a = (l * k) / K, b = (l * (k + 1)) / K; seg.set([x - f.x * a, y, z - f.z * a, x - f.x * b, y, z - f.z * b], (i * K + k) * 6); }
      }
      g.attributes['position'].needsUpdate = true;
    });
  }

  // cloud shadows: moving soft darkening on the terrain (works on slopes)
  const clouds = cloudShadowCount(live.sunProb);
  const terrainMesh = built.group.children[0] as THREE_NS.Mesh;
  if (terrainMesh?.material) {
    const mat = terrainMesh.material as THREE_NS.MeshLambertMaterial;
    const lit = built.sunElevation > 0 ? live.sunProb : 0;
    const u = { uTime: { value: 0 }, uWind: { value: wind.clone().multiplyScalar(Math.max(2, live.windMs) * 3) }, uCloud: { value: Math.min(1, clouds / 7) }, uSun: { value: lit } };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWorldXZ;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform float uTime; uniform vec2 uWind; uniform float uCloud; uniform float uSun; varying vec2 vWorldXZ;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
vec2 q = (vWorldXZ - uWind * uTime) / 140.0;
float c = vn(q) * 0.65 + vn(q * 2.3) * 0.35;
float shade = uCloud > 0.0 ? smoothstep(1.0 - uCloud * 0.75, 1.05 - uCloud * 0.6, c) * 0.38 : 0.0;
// sunlit ground warms up where no cloud shadow falls
vec3 warm = mix(vec3(1.0), vec3(1.05, 1.02, 0.94), uSun * (1.0 - shade * 2.0));
gl_FragColor.rgb *= warm * (1.0 - shade);`);
    };
    mat.needsUpdate = true;
    anim.push((t) => { u.uTime.value = t; u.uSun.value = built.sunElevation > 0 ? live.sunProb : 0; });
  }

  // sun shafts: tall soft beams along the real sun direction, swaying gently, strongest through broken cloud
  const shafts = sunShafts(live.sunProb, built.sunElevation);
  if (shafts.count) {
    const [sx, sy, sz] = built.sunDir;
    const dir = new THREE.Vector3(sx, sy, sz).normalize();
    const beamMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uI: { value: shafts.intensity } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform float uI; varying vec2 vUv;
        void main() {
          // a beam that widens towards the sky and fades at both ends
          float halfW = mix(0.18, 0.5, vUv.y);
          float across = 1.0 - smoothstep(0.0, halfW, abs(vUv.x - 0.5));
          float along = smoothstep(0.02, 0.2, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
          float flicker = 0.7 + 0.3 * sin(uTime * 0.6 + vUv.y * 5.0 + vUv.x * 3.0);
          float a = across * along * flicker * uI * 0.22;
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.52), a);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    const beams = new THREE.Group();
    beams.name = 'sunShafts';
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < shafts.count; i++) {
      const w = 26 + ((i * 37) % 30), len = 420;
      const g = new THREE.PlaneGeometry(w, len);
      g.translate(0, len / 2, 0);
      const m = new THREE.Mesh(g, beamMat);
      const a = (i / shafts.count) * Math.PI * 2 + i * 0.7, rr = (0.2 + 0.8 * Math.sqrt(((i * 53 + 17) % 97) / 97)) * RADIUS * 0.85;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      m.position.set(x, built.groundAt(x, z), z);
      m.quaternion.setFromUnitVectors(up, dir);
      m.userData['phase'] = i * 1.3;
      beams.add(m);
    }
    built.group.add(beams);
    anim.push((t) => {
      beamMat.uniforms['uTime'].value = t;
      beams.visible = built.sunElevation > 2;
      dir.set(...built.sunDir).normalize();
      // cylindrical billboard around the beam axis so each shaft keeps its width from any side
      const cam = built.group.userData['camera'] as THREE_NS.Camera | undefined;
      if (!cam) return;
      for (const b of beams.children) {
        const toCam = new THREE.Vector3().subVectors(cam.position, b.position).projectOnPlane(dir).normalize();
        const xAxis = new THREE.Vector3().crossVectors(dir, toCam).normalize();
        const zAxis = new THREE.Vector3().crossVectors(xAxis, dir).normalize();
        b.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, dir, zAxis));
        b.position.x += Math.sin(t * 0.15 + b.userData['phase']) * 0.02;
      }
    });
  }

  // trees sway downwind, more with stronger wind
  const trees = built.group.getObjectByName('trees') as THREE_NS.InstancedMesh | undefined;
  if (trees && live.windMs > 1) {
    const tu = { uTime: { value: 0 }, uWind: { value: wind.clone() }, uAmp: { value: Math.min(1.2, live.windMs * 0.08) } };
    const tm = trees.material as THREE_NS.MeshLambertMaterial;
    tm.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, tu);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec2 uWind; uniform float uAmp;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
          float bend = uAmp * (position.y / 8.0) * (0.6 + 0.4 * sin(uTime * 1.6 + ip.x * 0.13 + ip.z * 0.11));
          transformed.x += uWind.x * bend; transformed.z += uWind.y * bend;`);
    };
    tm.needsUpdate = true;
    anim.push((t) => { tu.uTime.value = t; });
  }

  let last = 0;
  built.group.userData['animate'] = (t: number) => {
    const dt = last ? Math.min(0.1, t - last) : 0.016;
    last = t;
    for (const f of anim) f(t, dt);
  };
}
