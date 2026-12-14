import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';
import { pointInRing } from './builders';
import { tileToLonLat, toLocal, type LatLon } from './geo';

export type Ring = [number, number][];
export interface Feat { layer: string; type: 1 | 2 | 3; props: Record<string, any>; parts: Ring[][] } // parts: polygons → rings, lines → [ring]

/** Decode an MVT tile into local-metre geometry (only the layers the scene draws). */
export function decodeTile(buf: ArrayBuffer, z: number, x: number, y: number, c: LatLon, layers: string[]): Feat[] {
  const vt = new VectorTile(new Pbf(new Uint8Array(buf)));
  const out: Feat[] = [];
  for (const name of layers) {
    const layer = vt.layers[name];
    if (!layer) continue;
    for (let i = 0; i < layer.length; i++) {
      const f = layer.feature(i);
      const ext = f.extent;
      const rings = f.loadGeometry().map((ring) => ring.map((p) => {
        const [lon, lat] = tileToLonLat(x + p.x / ext, y + p.y / ext, z);
        return toLocal(lat, lon, c);
      }) as Ring);
      const type = f.type as 1 | 2 | 3;
      let parts: Ring[][];
      if (type === 3) {
        parts = [];
        for (const r of rings) {
          const last = parts[parts.length - 1];
          if (last && r.length && pointInRing(r[0][0], r[0][1], last[0])) last.push(r); // inside the current outer ring → hole
          else parts.push([r]);
        }
      } else {
        parts = rings.map((r) => [r]);
      }
      out.push({ layer: name, type, props: f.properties as Record<string, any>, parts });
    }
  }
  return out;
}

export function signedArea(r: Ring): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  return a / 2;
}
