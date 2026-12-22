/** Builds the low-poly diorama of ~500 m around a point from the same PMTiles as the map. */
import type * as THREE_NS from 'three';
import { sunPosition } from '@clearspot/engine';
import { buildingHeight, pointInPolygon, terrainGrid, treePositions } from './builders';
import { fromLocal, tilesAround, toLocal, type LatLon } from './geo';
import { PALETTE } from './palette';
import { PROFILES, type QualityProfile } from './quality';
import { TerrainSampler, type TerrainTile } from './terrain';
import { decodeTile, type Feat, type Ring } from './vector';
import type { Obstacle } from './effects';

export const RADIUS = 380;
const VECTOR_Z = 14;
const TERRAIN_Z = 12;

export interface SceneSources {
  vector: (z: number, x: number, y: number) => Promise<ArrayBuffer | null>;
  terrain: (z: number, x: number, y: number) => Promise<TerrainTile | null>;
}

export interface BuiltScene {
  group: THREE_NS.Group; sun: THREE_NS.DirectionalLight; hemi: THREE_NS.HemisphereLight; groundAt: (x: number, z: number) => number; waterLevel: number | null; feats: Feat[];
  /** Building boxes for the wind flow; the sun's direction (unit, towards the sun) and elevation in degrees. */
  obstacles: Obstacle[]; sunDir: [number, number, number]; sunElevation: number;
  /** Move the real sun (or the moonlight) to another moment. */
  setTime: (at: Date) => void;
}

const ROAD_W: Record<string, number> = { motorway: 12, trunk: 11, primary: 9, secondary: 7.5, tertiary: 6.5, minor: 5, service: 3.5, track: 3, path: 1.8 };

export async function loadData(c: LatLon, src: SceneSources): Promise<{ feats: Feat[]; terrain: TerrainSampler }> {
  const vt = tilesAround(c, RADIUS + 60, VECTOR_Z);
  const tt = tilesAround(c, RADIUS + 60, TERRAIN_Z);
  const [vbufs, tts] = await Promise.all([
    Promise.all(vt.map(async (t) => ({ t, buf: await src.vector(VECTOR_Z, t.x, t.y) }))),
    Promise.all(tt.map((t) => src.terrain(TERRAIN_Z, t.x, t.y))),
  ]);
  const feats = vbufs.flatMap(({ t, buf }) => (buf ? decodeTile(buf, VECTOR_Z, t.x, t.y, c, ['building', 'transportation', 'water', 'landcover', 'landuse', 'park']) : []));
  return { feats, terrain: new TerrainSampler(tts.filter((x): x is TerrainTile => !!x)) };
}

/** Part of segment a→b inside the circle of radius r around the origin, or null. */
export function clipToCircle(a: [number, number], b: [number, number], r: number): [[number, number], [number, number]] | null {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const A = dx * dx + dz * dz, B = 2 * (a[0] * dx + a[1] * dz), C = a[0] * a[0] + a[1] * a[1] - r * r;
  if (A === 0) return C <= 0 ? [a, b] : null;
  const disc = B * B - 4 * A * C;
  if (disc <= 0) return null;
  const s = Math.sqrt(disc), t0 = Math.max(0, (-B - s) / (2 * A)), t1 = Math.min(1, (-B + s) / (2 * A));
  if (t0 >= t1) return null;
  return [[a[0] + t0 * dx, a[1] + t0 * dz], [a[0] + t1 * dx, a[1] + t1 * dz]];
}

/** Lower sea-level grid points into a seabed that deepens away from the shore (cells × 0.12 m/m, capped at depthM). */
export function sinkSeabed(P: Float32Array, n: number, r: number, h0: number, depthM: number): void {
  const cell = (2 * r) / (n - 1);
  const steps = new Int32Array(n * n).fill(-1); // grid steps to the nearest land point (plain BFS: each node once)
  const queue = new Int32Array(n * n);
  let head = 0, tail = 0;
  for (let k = 0; k < n * n; k++) if (P[k * 3 + 1] + h0 > 0.5) { steps[k] = 0; queue[tail++] = k; }
  while (head < tail) {
    const k = queue[head++], i = Math.floor(k / n), j = k % n;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
      const kk = ii * n + jj;
      if (steps[kk] < 0) { steps[kk] = steps[k] + 1; queue[tail++] = kk; }
    }
  }
  const dist = (k: number) => (steps[k] < 0 ? r : steps[k] * cell);
  for (let k = 0; k < n * n; k++) {
    if (P[k * 3 + 1] + h0 <= 0.5) P[k * 3 + 1] = -h0 - Math.min(depthM, 0.4 + dist(k) * 0.12);
  }
}

/**
 * Bend the ground near sea level to the mapped coastline: heights become the distance to the real shore, so the sea's edge
 * runs where the map has it instead of along the grid's cells.
 */
export function shapeShore(P: Float32Array, n: number, r: number, h0: number, water: Ring[][]): void {
  const cell = (2 * r) / (n - 1), sea = -h0 + 0.4, reach = cell * 1.6;
  const wet = (x: number, z: number, skip = -1) => water.some((w, i) => i !== skip && pointInPolygon(x, z, w));
  const shore: number[][] = [];
  water.forEach((rings, i) => { for (const ring of rings) for (let k = 0; k < ring.length; k++) {
    const a = ring[k], b = ring[(k + 1) % ring.length];
    if (Math.min(a[0], b[0]) > r + reach || Math.max(a[0], b[0]) < -r - reach || Math.min(a[1], b[1]) > r + reach || Math.max(a[1], b[1]) < -r - reach) continue;
    // where tiles meet, a cut edge lies inside the neighbour's water: not a shore
    if (!wet((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, i)) shore.push([a[0], a[1], b[0], b[1]]);
  } });
  if (!shore.length) return;
  for (let k = 0; k < n * n; k++) {
    const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2];
    if (y + h0 > 5 || x * x + z * z > (r + cell * 2) ** 2) continue;
    let d = Infinity;
    for (const [ax, az, bx, bz] of shore) {
      const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      d = Math.min(d, Math.hypot(x - ax - t * dx, z - az - t * dz));
    }
    const inside = wet(x, z);
    if (d < reach) P[k * 3 + 1] = sea + (inside ? -d : d) * 0.14;
    else if (inside && y > sea) P[k * 3 + 1] = sea - reach * 0.14;
    else if (!inside && y < sea) P[k * 3 + 1] = sea + reach * 0.14;
  }
}

function classAt(x: number, z: number, polys: { cls: string; rings: Ring[] }[]): string {
  for (const p of polys) if (pointInPolygon(x, z, p.rings)) return p.cls;
  return 'ground';
}

/** Height used where no terrain tile exists: above the sea test, so no sea disc or seabed. */
const FLAT_GROUND_M = 10;

export function buildScene(THREE: typeof THREE_NS, c: LatLon, data: { feats: Feat[]; terrain: TerrainSampler }, now: Date,
  profile: QualityProfile = PROFILES.mid, depthM = 6): BuiltScene {
  const group = new THREE.Group();
  if (data.terrain.covers && !data.terrain.covers(c.lat, c.lon)) {
    // no elevation data here yet (terrain tiles cover the pilot areas): flat dry ground, never a flooded city
    data = { ...data, terrain: { height: () => FLAT_GROUND_M, covers: () => true } as unknown as TerrainSampler };
  }
  const h0 = data.terrain.height(c.lat, c.lon);
  const groundAt = (x: number, z: number) => { const [lat, lon] = fromLocal(x, z, c); return data.terrain.height(lat, lon) - h0; };
  const polys: { cls: string; rings: Ring[] }[] = [];
  const order = (f: Feat): string | null => {
    const k = f.props['class'];
    if (f.layer === 'water') return 'water';
    if (f.layer === 'landcover' && k === 'sand') return 'sand';
    if (f.layer === 'landcover' && (k === 'wood' || k === 'forest')) return 'wood';
    if ((f.layer === 'park' && (k === 'park' || k === undefined || k === 'garden')) || (f.layer === 'landcover' && (k === 'grass' || k === 'farmland' || k === 'wetland'))) return 'grass';
    if (f.layer === 'landuse' && (k === 'residential' || k === 'suburb' || k === 'neighbourhood')) return 'residential';
    return null;
  };
  const rank: Record<string, number> = { water: 0, sand: 1, wood: 2, grass: 3, residential: 4 };
  for (const f of data.feats) {
    if (f.type !== 3) continue;
    const cls = order(f);
    if (cls) for (const rings of f.parts) polys.push({ cls, rings });
  }
  polys.sort((a, b) => rank[a.cls] - rank[b.cls]);
  const color = (cls: string) => new THREE.Color((PALETTE as any)[cls] ?? PALETTE.ground);

  // --- terrain: round diorama plate, flat-shaded, coloured by land cover
  const grid = terrainGrid(profile.grid, RADIUS, groundAt);
  sinkSeabed(grid.positions, grid.n, RADIUS, h0, depthM);
  shapeShore(grid.positions, grid.n, RADIUS, h0, polys.filter((p) => p.cls === 'water').map((p) => p.rings));
  const geo = new THREE.BufferGeometry();
  const pos: number[] = [], col: number[] = [];
  const n = grid.n, P = grid.positions;
  const v = (i: number, j: number) => [P[(i * n + j) * 3], P[(i * n + j) * 3 + 1], P[(i * n + j) * 3 + 2]];
  // vertices past the edge are pulled onto the circle, so the plate has a clean round cut
  const cut = (p: number[]) => { const d = Math.hypot(p[0], p[2]); return d <= RADIUS ? p : [(p[0] * RADIUS) / d, p[1], (p[2] * RADIUS) / d]; };
  let waterLevel: number | null = null;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      for (const raw of [[v(i, j), v(i + 1, j), v(i, j + 1)], [v(i + 1, j), v(i + 1, j + 1), v(i, j + 1)]]) {
        if (raw.every((p) => p[0] * p[0] + p[2] * p[2] > RADIUS * RADIUS)) continue;
        const tri = raw.map(cut);
        const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cz = (tri[0][2] + tri[1][2] + tri[2][2]) / 3;
        const cls = classAt(cx, cz, polys);
        const below = tri.some((p) => p[1] + h0 < 0.4); // under the sea surface: seabed, not a painted lake
        if (cls === 'water' && !below) waterLevel = waterLevel === null ? Math.min(...tri.map((p) => p[1])) : Math.min(waterLevel, ...tri.map((p) => p[1]));
        const c3 = color(below ? 'sand' : cls);
        for (const p of tri) { pos.push(p[0], p[1], p[2]); col.push(c3.r, c3.g, c3.b); }
      }
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  terrain.receiveShadow = profile.shadows;
  group.add(terrain);

  // the cut side of the land: follows the terrain's edge down to a level foot
  const minH = Math.min(...Array.from({ length: 36 }, (_, k) => groundAt(RADIUS * Math.cos(k / 5.73), RADIUS * Math.sin(k / 5.73))));
  const foot = Math.max(minH, -h0 - depthM) - 30, SEG = 180, side: number[] = [], shade: number[] = [];
  const topC = new THREE.Color(PALETTE.base), footC = topC.clone().multiplyScalar(0.55);
  const edge = (k: number) => { const a = (k / SEG) * Math.PI * 2, x = RADIUS * Math.cos(a), z = RADIUS * Math.sin(a); return [x, Math.max(groundAt(x, z), -h0), z]; };
  for (let k = 0; k < SEG; k++) {
    const a = edge(k), b = edge(k + 1);
    side.push(...a, ...b, a[0], foot, a[2], ...b, b[0], foot, b[2], a[0], foot, a[2]);
    for (const c3 of [topC, topC, footC, topC, footC, footC]) shade.push(c3.r, c3.g, c3.b);
  }
  const rimGeo = new THREE.BufferGeometry();
  rimGeo.setAttribute('position', new THREE.Float32BufferAttribute(side, 3));
  rimGeo.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  rimGeo.computeVertexNormals();
  const rim = new THREE.Mesh(rimGeo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  group.add(rim);

  // --- sea: a disc at sea level inside the plate; land rises above it, lakes are coloured into the terrain
  let seaPresent = false;
  for (let k = 1; k < P.length; k += 3) if (P[k] + h0 < 0.5) { seaPresent = true; break; }
  if (seaPresent) {
    const g = new THREE.CircleGeometry(RADIUS - 0.5, 96);
    g.rotateX(-Math.PI / 2);
    const sea = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: PALETTE.water, transparent: true, opacity: 0.9 }));
    sea.position.y = -h0 + 0.4;
    sea.name = 'water';
    sea.receiveShadow = profile.shadows;
    group.add(sea);
    waterLevel = sea.position.y;
  }

  // --- roads: ribbons draped over the terrain
  const roadPos: number[] = [];
  for (const f of data.feats) {
    if (f.layer !== 'transportation' || f.type !== 2) continue;
    const w = (ROAD_W[f.props['class']] ?? 4) / 2;
    for (const [line] of f.parts) {
      for (let k = 0; k < line.length - 1; k++) {
        const seg = clipToCircle(line[k], line[k + 1], RADIUS - 1);
        if (!seg) continue;
        const [[x1, z1], [x2, z2]] = seg;
        const len = Math.hypot(x2 - x1, z2 - z1) || 1, nx = (-(z2 - z1) / len) * w, nz = ((x2 - x1) / len) * w;
        const y1 = groundAt(x1, z1) + 0.35, y2 = groundAt(x2, z2) + 0.35;
        const a = [x1 + nx, y1, z1 + nz], b = [x1 - nx, y1, z1 - nz], cc = [x2 + nx, y2, z2 + nz], d = [x2 - nx, y2, z2 - nz];
        roadPos.push(...a, ...b, ...cc, ...b, ...d, ...cc);
      }
    }
  }
  if (roadPos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
    g.computeVertexNormals();
    const roads = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: PALETTE.road, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    roads.receiveShadow = profile.shadows;
    group.add(roads);
  }

  // --- buildings: real footprints extruded to their height, standing on the lowest ground under them
  const wallMat = new THREE.MeshLambertMaterial({ color: PALETTE.wall, flatShading: true });
  const obstacles: Obstacle[] = [];
  for (const f of data.feats) {
    if (f.layer !== 'building' || f.type !== 3) continue;
    for (const rings of f.parts) {
      const outer = rings[0];
      if (outer.length < 3) continue;
      const cx = outer.reduce((s, p) => s + p[0], 0) / outer.length, cz = outer.reduce((s, p) => s + p[1], 0) / outer.length;
      if (cx * cx + cz * cz > (RADIUS - 6) ** 2) continue;
      const h = buildingHeight({ render_height: f.props['render_height'], building: f.props['class'] });
      const minH = Number(f.props['render_min_height'] ?? 0);
      const shape = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)));
      for (const hole of rings.slice(1)) shape.holes.push(new THREE.Path(hole.map(([x, z]) => new THREE.Vector2(x, -z))));
      const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(2.5, h - minH), bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      const base = Math.min(...outer.map(([x, z]) => groundAt(x, z)));
      const m = new THREE.Mesh(g, wallMat);
      m.position.y = base + minH;
      const xs = outer.map((p) => p[0]), zs = outer.map((p) => p[1]);
      obstacles.push({ x: cx, z: cz, hw: (Math.max(...xs) - Math.min(...xs)) / 2 + 1, hd: (Math.max(...zs) - Math.min(...zs)) / 2 + 1, h });
      m.castShadow = profile.shadows;
      m.receiveShadow = profile.shadows;
      group.add(m);
    }
  }

  // --- trees: deterministic, inside wood and green areas
  const green = polys.filter((p) => p.cls === 'wood' || p.cls === 'grass');
  const wet = polys.filter((p) => p.cls === 'water');
  const dry = (x: number, z: number) => groundAt(x, z) + h0 > 1 && !wet.some((p) => pointInPolygon(x, z, p.rings));
  const trees = treePositions(c, RADIUS - 4, profile.treeSpacing, (x, z) => dry(x, z) && green.some((p) => pointInPolygon(x, z, p.rings)),
    (x, z) => (polys.find((p) => pointInPolygon(x, z, p.rings))?.cls === 'wood' ? 0.9 : 0.35));
  if (trees.length) {
    const cone = new THREE.ConeGeometry(2.6, 7.5, 6);
    cone.translate(0, 5.2, 0);
    const inst = new THREE.InstancedMesh(cone, new THREE.MeshLambertMaterial({ color: PALETTE.tree, flatShading: true }), trees.length);
    const m4 = new THREE.Matrix4();
    trees.forEach(([x, z], k) => {
      const s = 0.8 + ((Math.abs(x * 13.37 + z * 7.11) % 1) * 0.5);
      m4.makeScale(s, s, s).setPosition(x, groundAt(x, z), z);
      inst.setMatrixAt(k, m4);
    });
    inst.castShadow = profile.shadows;
    inst.name = 'trees';
    group.add(inst);
  }

  // --- real sun: warm and low at the ends of the day, white and high at noon; moonlight and lit walls at night
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = profile.shadows;
  if (profile.shadows) {
    sun.shadow.mapSize.set(profile.shadowMap, profile.shadowMap);
    const cam = sun.shadow.camera as THREE_NS.OrthographicCamera;
    cam.left = cam.bottom = -RADIUS - 20; cam.right = cam.top = RADIUS + 20; cam.near = 10; cam.far = 1600;
    sun.shadow.bias = -0.0006;
  }
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  group.add(sun, sun.target, hemi);
  const low = new THREE.Color(0xffa866), high = new THREE.Color(0xfff6e4);
  const built: BuiltScene = { group, sun, hemi, groundAt, waterLevel, feats: data.feats, obstacles, sunDir: [0, 1, 0], sunElevation: 0, setTime };
  function setTime(at: Date): void {
    const { elevation, azimuth } = sunPosition(at, c.lat, c.lon);
    const day = elevation > 0, az = (azimuth * Math.PI) / 180;
    const el = ((day ? Math.max(elevation, 3) : 38) * Math.PI) / 180;
    const k = Math.max(0, Math.min(1, elevation / 28));
    sun.color.copy(day ? low.clone().lerp(high, k) : new THREE.Color(0xa9b9ff));
    sun.intensity = day ? 0.9 + Math.min(1, elevation / 6) * (1.7 + k * 0.7) : 0.9;
    sun.position.set(Math.sin(az) * Math.cos(el) * 600, Math.sin(el) * 600, -Math.cos(az) * Math.cos(el) * 600);
    hemi.color.set(day ? 0xc4e0ff : 0x5b6dc4);
    hemi.groundColor.set(day ? 0xe6d3a8 : 0x262d5c);
    hemi.intensity = day ? 1.2 + (1 - k) * 0.5 : 1.25;
    wallMat.emissive.set(0xffb95e);
    wallMat.emissiveIntensity = day ? 0 : 0.3;
    group.userData['light'] = day ? 0.8 + k * 0.25 : 0.14;
    built.sunDir[0] = Math.sin(az) * Math.cos(el); built.sunDir[1] = Math.sin(el); built.sunDir[2] = -Math.cos(az) * Math.cos(el);
    built.sunElevation = elevation;
  }
  setTime(now);
  return built;
}
