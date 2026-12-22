import { buildingHeight, terrainGrid, treePositions } from './builders';
import { lonLatToTile, tileToLonLat, toLocal } from './geo';
import { decodeTerrainPixel, TerrainSampler } from './terrain';

const C = { lat: 39.941, lon: 32.8644 };

describe('local coordinates', () => {
  it('puts the centre at the origin and north at −z', () => {
    expect(toLocal(C.lat, C.lon, C)).toEqual([0, 0]);
    const [x, z] = toLocal(C.lat + 100 / 111_132, C.lon, C);
    expect(Math.abs(x)).toBeLessThan(0.01);
    expect(Math.abs(z + 100)).toBeLessThan(0.5);
  });
  it('round-trips slippy tile coordinates', () => {
    const t = lonLatToTile(32.8644, 39.941, 14);
    const [lon, lat] = tileToLonLat(t.x + 0.5, t.y + 0.5, 14);
    expect(Math.abs(lon - 32.8644)).toBeLessThan(0.02);
    expect(Math.abs(lat - 39.941)).toBeLessThan(0.02);
  });
});

describe('terrain', () => {
  it('decodes Mapbox terrain-RGB', () => {
    // 980 m → (980 + 10000) × 10 = 109800 = 1·65536 + 172·256 + 232
    expect(decodeTerrainPixel(1, 172, 232)).toBeCloseTo(980, 6);
  });
  it('samples a tile bilinearly', () => {
    const px = new Uint8ClampedArray(2 * 2 * 4);
    const put = (i: number, h: number) => { const v = Math.round((h + 10000) * 10); px.set([v >> 16, (v >> 8) & 255, v & 255, 255], i * 4); };
    put(0, 100); put(1, 200); put(2, 100); put(3, 200);
    const s = new TerrainSampler([{ z: 1, x: 1, y: 0, size: 2, pixels: px }]);
    const [lonW] = tileToLonLat(1.25, 0.5, 1), [lonE] = tileToLonLat(1.75, 0.5, 1), [, lat] = tileToLonLat(1.5, 0.5, 1);
    expect(s.height(lat, (lonW + lonE) / 2)).toBeCloseTo(150, 0);
  });
  it('builds a grid with gridN² vertices', () => {
    expect(terrainGrid(48, 260, () => 0).positions.length / 3).toBe(48 * 48);
  });
});

describe('buildings and trees', () => {
  it('uses real heights when known, levels next, then a type default', () => {
    expect(buildingHeight({ render_height: 16 })).toBe(16);
    expect(buildingHeight({ levels: 5 })).toBe(16);
    expect(buildingHeight({})).toBe(8);
  });
  it('places trees deterministically from the coordinates', () => {
    const inside = () => true;
    const a = treePositions(C, 100, 12, inside, () => 1);
    const b = treePositions(C, 100, 12, inside, () => 1);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(20);
    expect(treePositions({ lat: 39.9, lon: 32.8 }, 100, 12, inside, () => 1)).not.toEqual(a);
  });
});

import * as THREE from 'three';
import { buildScene, RADIUS } from './scene-builder';
import type { Feat } from './vector';

describe('scene assembly at the coast', () => {
  const C2 = { lat: 36.55, lon: 29.11 };
  const square: [number, number][] = [[-400, -400], [400, -400], [400, 400], [-400, 400], [-400, -400]];
  const feats: Feat[] = [
    { layer: 'park', type: 3, props: { class: 'protected_area' }, parts: [[square]] },
    { layer: 'landcover', type: 3, props: { class: 'wood' }, parts: [[square]] },
    { layer: 'water', type: 3, props: { class: 'ocean' }, parts: [[[[0, -400], [400, -400], [400, 400], [0, 400], [0, -400]]]] },
  ];
  // land (40 m) west of the centre, sea (0 m) east of it
  const terrain = { height: (_lat: number, lon: number) => (lon < C2.lon ? 40 : 0) } as any;
  const built = buildScene(THREE, C2, { feats, terrain }, new Date('2026-12-14T09:00:00Z'));

  it('grows no trees on the sea', () => {
    const inst = built.group.children.find((o: any) => o.isInstancedMesh) as THREE.InstancedMesh;
    const m = new THREE.Matrix4(), p = new THREE.Vector3();
    for (let k = 0; k < inst.count; k++) { inst.getMatrixAt(k, m); p.setFromMatrixPosition(m); expect(p.x).toBeLessThan(0); }
  });
  it('keeps the sea inside the round plate', () => {
    built.group.updateMatrixWorld(true);
    const box = new THREE.Box3();
    built.group.children.filter((o) => o.name === 'water').forEach((o) => box.expandByObject(o));
    expect(box.isEmpty()).toBe(false);
    expect(Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z))).toBeLessThanOrEqual(RADIUS + 1);
  });
});

import { clipToCircle } from './scene-builder';
describe('road clipping', () => {
  it('cuts a segment at the plate edge and drops one fully outside', () => {
    const seg = clipToCircle([0, 0], [500, 0], 260)!;
    expect(seg[1][0]).toBeCloseTo(260, 6);
    expect(clipToCircle([300, 300], [400, 300], 260)).toBeNull();
  });
});

import { sinkSeabed } from './scene-builder';
describe('seabed', () => {
  it('deepens away from the shore and stops at the given depth', () => {
    const n = 20, P = new Float32Array(n * n * 3);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) P[(i * n + j) * 3 + 1] = j < 5 ? 30 : 0; // land in the first 5 columns
    sinkSeabed(P, n, 100, 0, 6);
    const y = (i: number, j: number) => P[(i * n + j) * 3 + 1];
    expect(y(10, 6)).toBeLessThan(0);
    expect(y(10, 19)).toBeLessThan(y(10, 6));
    expect(y(10, 19)).toBeGreaterThanOrEqual(-6);
    expect(y(10, 2)).toBe(30);
  });
});

describe('seabed on the real grid size', () => {
  it('terminates for a 64 × 64 grid over 260 m (float cell size)', () => {
    const n = 64, P = new Float32Array(n * n * 3);
    P[1] = 2.3; P[(n * n - 1) * 3 + 1] = 2.3; // two land points in opposite corners, everything else sea
    sinkSeabed(P, n, 260, 0.37, 6);
    expect(Math.min(...Array.from({ length: n * n }, (_, k) => P[k * 3 + 1]))).toBeGreaterThanOrEqual(-6 - 0.37 - 1e-4);
  }, 5000);
});

describe('scene without a terrain tile', () => {
  it('stands on flat dry ground instead of sinking the city into the sea', () => {
    const C3 = { lat: 41.01, lon: 28.97 }; // a city with no terrain tile loaded
    const feats: Feat[] = [{ layer: 'building', type: 3, props: { render_height: 12 }, parts: [[[[-20, -20], [20, -20], [20, 20], [-20, 20], [-20, -20]]]] }];
    const built = buildScene(THREE, C3, { feats, terrain: new TerrainSampler([]) }, new Date('2026-12-14T09:00:00Z'));
    expect(built.group.children.filter((o) => o.name === 'water')).toHaveLength(0);
  });
});

describe('shoreline', () => {
  it('crosses sea level on the mapped coast, not on grid cells', async () => {
    const { shapeShore } = await import('./scene-builder');
    const { terrainGrid } = await import('./builders');
    const g = terrainGrid(21, 100, (x) => (x > 0 ? 2 : -5)); // coarse 10 m cells; the mapped shore runs at x = 3
    shapeShore(g.positions, 21, 100, 0, [[[[-300, -300], [3, -300], [3, 300], [-300, 300]]]]);
    const y = (j: number) => g.positions[(10 * 21 + j) * 3 + 1] - 0.4;
    const t = y(10) / (y(10) - y(11)); // zero crossing between x = 0 and x = 10
    expect(t * 10).toBeCloseTo(3, 1);
  });
});
