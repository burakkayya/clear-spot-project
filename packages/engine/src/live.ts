/** Decoded live tiles as seamless fields. */
import { decodeI8, decodeU16, decodeU8, GridField, TiledField } from './grid';
import type { LiveTile } from './schema';

export interface LiveData {
  validFrom: Date; stepMinutes: number; steps: number; issuedAt: Date;
  sun: TiledField; precipRate: TiledField; precipType: TiledField; fogTop: TiledField;
  t2m: TiledField; wind10: TiledField; windDir: TiledField; clear?: TiledField;
}

export function liveData(tiles: LiveTile[]): LiveData {
  const m = (f: (t: LiveTile) => GridField) => new TiledField(new Map(tiles.map((t) => [t.tile, f(t)])));
  const hg = (t: LiveTile) => ({ lat0: t.grid.lat0, lon0: t.grid.lon0, dLat: t.hourly.gridStep, dLon: t.hourly.gridStep, nLat: t.hourly.nLat, nLon: t.hourly.nLon });
  const first = tiles[0];
  const withClear = tiles.every((t) => (t.fields as any).clearProb);
  return {
    validFrom: new Date(first?.validFrom ?? 0), issuedAt: new Date(first?.issuedAt ?? 0),
    stepMinutes: first?.stepMinutes ?? 15, steps: first?.steps ?? 21,
    sun: m((t) => new GridField(t.grid, decodeU8(t.fields.sunProb), t.steps, 255)),
    precipRate: m((t) => new GridField(t.grid, decodeU8(t.fields.precipRate), t.steps, null)),
    precipType: m((t) => new GridField(t.grid, decodeU8(t.fields.precipType), t.steps, null)),
    fogTop: m((t) => new GridField(t.grid, decodeU16(t.fields.fogTopM), 1, null)),
    t2m: m((t) => new GridField(hg(t), decodeI8(t.hourly.t2m), t.hourly.hours, null)),
    wind10: m((t) => new GridField(hg(t), decodeU8(t.hourly.wind10), t.hourly.hours, null)),
    windDir: m((t) => new GridField(hg(t), decodeU8(t.hourly.windDir), t.hourly.hours, null)),
    clear: withClear ? m((t) => new GridField(t.grid, decodeU8((t.fields as any).clearProb), t.steps, null)) : undefined,
  };
}
