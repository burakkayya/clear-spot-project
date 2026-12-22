/**
 * The map's light-and-weather layer (one WebGL custom layer): warm light pools where the sun is out, soft cloud shadows
 * drifting with the wind, thin rain streaks, slow snow and faint wind trails. Data comes from the live tiles as one RGBA
 * texel per 2 km cell; motion stops under prefers-reduced-motion.
 */
import type { LiveData } from '@clearspot/engine';
import type { CustomLayerInterface, Map as MlMap } from 'maplibre-gl';

export interface WeatherTexture { tile: string; width: number; height: number; data: Uint8Array; bounds: [number, number, number, number]; open?: [number, number, number, number] }
export interface WeatherWind { toX: number; toY: number; speed: number }

/** R = sunshine 0–255, G = cloud cover, B = precipitation intensity, A = kind (0 none, 85 rain, 170 snow, 255 mixed). */
export function weatherTexture(live: LiveData, tile: string, now: Date): WeatherTexture | null {
  const sun = live.sun.tiles.get(tile);
  if (!sun) return null;
  const rate = live.precipRate.tiles.get(tile), kind = live.precipType.tiles.get(tile), clear = live.clear?.tiles.get(tile);
  const { nLat, nLon, lat0, lon0, dLat, dLon } = sun.grid;
  const step = Math.max(0, Math.min(live.steps - 1, Math.round((now.getTime() - live.validFrom.getTime()) / (live.stepMinutes * 60_000))));
  const data = new Uint8Array(nLat * nLon * 4);
  for (let i = 0; i < nLat; i++) for (let j = 0; j < nLon; j++) {
    const k = (i * nLon + j) * 4;
    const s = sun.cell(i, j, step);
    const day = !Number.isNaN(s) && s !== 255;
    const c = clear?.cell(i, j, step);
    const cloudy = day ? 100 - s : c !== undefined && !Number.isNaN(c) ? 100 - c : 50;
    const r = (rate?.cell(i, j, step) ?? 0) / 10; // mm/h
    const t = kind?.cell(i, j, step) ?? 0;
    data[k] = day ? Math.round((s / 100) * 255) : 0;
    data[k + 1] = Math.round((Math.max(0, Math.min(100, cloudy)) / 100) * 255);
    data[k + 2] = r < 0.1 ? 0 : Math.min(255, Math.round(60 + r * 40));
    data[k + 3] = r < 0.1 ? 0 : t === 2 ? 170 : t === 3 ? 255 : 85;
  }
  return { tile, width: nLon, height: nLat, data, bounds: [lon0, lat0, lon0 + nLon * dLon, lat0 + nLat * dLat] };
}

const VERT = `
attribute vec2 aPos; attribute vec2 aUv;
uniform mat4 uMatrix;
varying vec2 vUv; varying vec2 vMerc;
void main() { vUv = aUv; vMerc = aPos - vec2(0.59, 0.377); /* counted from Türkiye, to keep the noise coordinates small */ gl_Position = uMatrix * vec4(aPos, 0.0, 1.0); }`;

const FRAG = `
precision highp float; // the noise needs it: with less, its cells show as straight edges
uniform sampler2D uTex; uniform float uTime; uniform vec2 uWind; uniform float uWindSpeed; uniform float uScale; uniform float uDark;
uniform vec2 uSize; uniform vec4 uOpen; // edges with no neighbouring tile (S, E, N, W): feathered out
varying vec2 vUv; varying vec2 vMerc;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
void main() {
  vec4 w = texture2D(uTex, (vUv * uSize + 1.0) / (uSize + 2.0)); // one-cell border copied from the neighbours: no seam
  float sun = w.r, cloud = w.g, wet = w.b, kind = w.a;
  vec2 p = vMerc * uScale;
  vec2 drift = uWind * uTime * (0.015 + uWindSpeed * 0.004);
  float edge = 1.0;
  edge *= mix(1.0, smoothstep(0.0, 0.12, vUv.y), uOpen.x);
  edge *= mix(1.0, smoothstep(0.0, 0.12, 1.0 - vUv.x), uOpen.y);
  edge *= mix(1.0, smoothstep(0.0, 0.12, 1.0 - vUv.y), uOpen.z);
  edge *= mix(1.0, smoothstep(0.0, 0.12, vUv.x), uOpen.w);
  // light pools: glowing islands of sunshine over a faint warm base, slowly breathing as the air moves
  float sunny = smoothstep(0.3, 1.0, sun);
  float pools = smoothstep(0.36, 0.80, fbm(p * 0.42 - drift * 0.4 + 3.7));
  float sparkle = fbm(p * 2.2 + uTime * 0.05);
  vec3 warm = mix(vec3(0.98, 0.70, 0.14), vec3(1.0, 0.93, 0.64), pools * 0.7 + sparkle * 0.3);
  float glow = sunny * (0.14 + 0.58 * pools + 0.08 * sparkle);
  float a = glow * (uDark > 0.5 ? 0.45 : 1.0) * edge;
  vec3 col = warm * a;
  // cloud shadows: soft islands drifting downwind
  float cl = fbm(p * 0.32 - drift);
  float sh = cloud * smoothstep(0.40, 0.74, cl) * (1.0 - 0.6 * glow);
  vec3 shadeCol = uDark > 0.5 ? vec3(0.01, 0.02, 0.07) : vec3(0.20, 0.29, 0.44);
  float sa = sh * (uDark > 0.5 ? 0.35 : 0.26) * edge;
  col = col * (1.0 - sa) + shadeCol * sa; a = a + sa * (1.0 - a);
  // rain: fine slanted streaks falling with the wind
  if (wet > 0.02 && kind < 0.5) {
    vec2 r = vec2(p.x * 7.0 + p.y * (0.4 + uWind.x * 0.6), p.y * 1.6 + uTime * 2.2);
    float streak = smoothstep(0.93, 1.0, fract(r.x + hash(floor(r.yy)) * 3.0)) * smoothstep(0.0, 0.6, fract(r.y));
    float ra = streak * min(1.0, wet * 1.6) * 0.55;
    vec3 rc = uDark > 0.5 ? vec3(0.65, 0.75, 0.85) : vec3(0.30, 0.42, 0.52);
    col = col * (1.0 - ra) + rc * ra; a = a + ra * (1.0 - a);
  }
  // snow: slow drifting flakes
  if (wet > 0.02 && kind > 0.5 && kind < 0.8 || kind > 0.9) {
    vec2 g = p * 9.0 + vec2(uWind.x * uTime * 0.3, uTime * 0.45);
    vec2 id = floor(g); vec2 f = fract(g) - 0.5 - (vec2(hash(id), hash(id + 3.1)) - 0.5) * 0.6;
    float flake = smoothstep(0.09, 0.04, length(f)) * step(0.45, hash(id + 7.7));
    float fa = flake * min(1.0, wet * 1.8) * 0.8;
    col = col * (1.0 - fa) + vec3(1.0) * fa; a = a + fa * (1.0 - a);
  }
  // wind trails: faint long streaks along the wind once it is noticeable
  if (uWindSpeed > 3.5) {
    vec2 perp = vec2(-uWind.y, uWind.x);
    float along = dot(p, uWind), across = dot(p, perp);
    float n = noise(vec2(along * 0.7 - uTime * (0.3 + uWindSpeed * 0.05), across * 9.0));
    float trail = smoothstep(0.80, 0.97, n) * smoothstep(3.5, 10.0, uWindSpeed) * 0.22;
    vec3 tc = uDark > 0.5 ? vec3(0.9, 0.88, 0.8) : vec3(1.0, 0.99, 0.95);
    col = col * (1.0 - trail) + tc * trail; a = a + trail * (1.0 - a);
  }
  gl_FragColor = vec4(col, a);
}`;

/** The tile's texels with a one-cell border from the neighbouring tiles (its own edge where there is none). */
export function padded(t: WeatherTexture, all: WeatherTexture[]): Uint8Array {
  const W = t.width + 2, H = t.height + 2, out = new Uint8Array(W * H * 4);
  const at = (dLon: number, dLat: number) => all.find((o) => o.width === t.width && o.height === t.height && Math.abs(o.bounds[0] - t.bounds[0] - dLon) < 1e-6 && Math.abs(o.bounds[1] - t.bounds[1] - dLat) < 1e-6);
  const near = new Map<string, WeatherTexture | undefined>();
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) near.set(`${x},${y}`, at(x, y));
  for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) {
    const ox = j === 0 ? -1 : j === W - 1 ? 1 : 0, oy = i === 0 ? -1 : i === H - 1 ? 1 : 0;
    const o = near.get(`${ox},${oy}`), src = o ?? t;
    const x = o ? (j - 1 + t.width) % t.width : Math.max(0, Math.min(t.width - 1, j - 1)), y = o ? (i - 1 + t.height) % t.height : Math.max(0, Math.min(t.height - 1, i - 1));
    out.set(src.data.subarray((y * t.width + x) * 4, (y * t.width + x) * 4 + 4), (i * W + j) * 4);
  }
  return out;
}

const merc = (lon: number, lat: number): [number, number] => {
  const s = Math.sin((lat * Math.PI) / 180);
  return [(lon + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
};

export interface WeatherLayerHandle { layer: CustomLayerInterface; update(textures: WeatherTexture[], wind: WeatherWind, dark: boolean): void }

/** Build the custom layer; `update` swaps in fresh textures, wind and theme. */
export function createWeatherLayer(id = 'cs-weather'): WeatherLayerHandle {
  let gl: WebGLRenderingContext | null = null, map: MlMap | null = null, prog: WebGLProgram | null = null;
  let quads: { tex: WebGLTexture; buf: WebGLBuffer; open: [number, number, number, number]; size: [number, number] }[] = [];
  let pending: WeatherTexture[] = [], wind: WeatherWind = { toX: 1, toY: 0, speed: 0 }, dark = false, raf = 0;
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const t0 = performance.now();

  const upload = () => {
    if (!gl) return;
    for (const q of quads) { gl.deleteTexture(q.tex); gl.deleteBuffer(q.buf); }
    quads = pending.map((t) => {
      const tex = gl!.createTexture()!;
      gl!.bindTexture(gl!.TEXTURE_2D, tex);
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, t.width + 2, t.height + 2, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, padded(t, pending));
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
      const [w, s, e, n] = t.bounds;
      const [x0, y0] = merc(w, n), [x1, y1] = merc(e, s);
      // two triangles: position (mercator) + uv (v = 0 at the southern edge, matching row 0 of the texture)
      const v = new Float32Array([x0, y1, 0, 0, x1, y1, 1, 0, x0, y0, 0, 1, x0, y0, 0, 1, x1, y1, 1, 0, x1, y0, 1, 1]);
      const buf = gl!.createBuffer()!;
      gl!.bindBuffer(gl!.ARRAY_BUFFER, buf);
      gl!.bufferData(gl!.ARRAY_BUFFER, v, gl!.STATIC_DRAW);
      const has = (dLat: number, dLon: number) => pending.some((o) => o.bounds[0] === w + dLon && o.bounds[1] === s + dLat);
      const open: [number, number, number, number] = [has(-1, 0) ? 0 : 1, has(0, 1) ? 0 : 1, has(1, 0) ? 0 : 1, has(0, -1) ? 0 : 1];
      return { tex, buf, open, size: [t.width, t.height] as [number, number] };
    });
    map?.triggerRepaint();
  };

  const layer: CustomLayerInterface = {
    id, type: 'custom', renderingMode: '2d',
    onAdd(m: MlMap, g: WebGLRenderingContext | WebGL2RenderingContext) {
      map = m; gl = g as WebGLRenderingContext;
      const sh = (type: number, src: string) => { const s = gl!.createShader(type)!; gl!.shaderSource(s, src); gl!.compileShader(s); return s; };
      prog = gl.createProgram()!;
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      upload();
      const loop = () => { raf = requestAnimationFrame(loop); if (document.visibilityState === 'visible') map?.triggerRepaint(); };
      if (!reduced) raf = requestAnimationFrame(loop);
      m.getContainer().setAttribute('data-weather-layer', 'on');
    },
    onRemove() { cancelAnimationFrame(raf); for (const q of quads) { gl?.deleteTexture(q.tex); gl?.deleteBuffer(q.buf); } quads = []; },
    render(g: WebGLRenderingContext | WebGL2RenderingContext, args: any) {
      if (!prog || !quads.length) return;
      const c = g as WebGLRenderingContext;
      const matrix = args?.defaultProjectionData?.mainMatrix ?? args?.modelViewProjectionMatrix ?? args;
      c.useProgram(prog);
      c.uniformMatrix4fv(c.getUniformLocation(prog, 'uMatrix'), false, matrix);
      c.uniform1f(c.getUniformLocation(prog, 'uTime'), reduced ? 0 : (performance.now() - t0) / 1000);
      c.uniform2f(c.getUniformLocation(prog, 'uWind'), wind.toX, wind.toY);
      c.uniform1f(c.getUniformLocation(prog, 'uWindSpeed'), wind.speed);
      c.uniform1f(c.getUniformLocation(prog, 'uScale'), Math.pow(2, map!.getZoom()) * 5.12);
      c.uniform1f(c.getUniformLocation(prog, 'uDark'), dark ? 1 : 0);
      c.enable(c.BLEND);
      c.blendFunc(c.ONE, c.ONE_MINUS_SRC_ALPHA);
      const aPos = c.getAttribLocation(prog, 'aPos'), aUv = c.getAttribLocation(prog, 'aUv');
      for (const q of quads) {
        c.bindBuffer(c.ARRAY_BUFFER, q.buf);
        c.enableVertexAttribArray(aPos); c.vertexAttribPointer(aPos, 2, c.FLOAT, false, 16, 0);
        c.enableVertexAttribArray(aUv); c.vertexAttribPointer(aUv, 2, c.FLOAT, false, 16, 8);
        c.activeTexture(c.TEXTURE0); c.bindTexture(c.TEXTURE_2D, q.tex);
        c.uniform1i(c.getUniformLocation(prog, 'uTex'), 0);
        c.uniform4f(c.getUniformLocation(prog, 'uOpen'), ...q.open);
        c.uniform2f(c.getUniformLocation(prog, 'uSize'), ...q.size);
        c.drawArrays(c.TRIANGLES, 0, 6);
      }
    },
  };
  return { layer, update(textures, w, d) { pending = textures; wind = w; dark = d; upload(); } };
}
