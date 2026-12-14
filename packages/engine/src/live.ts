/** Decoded live tiles as seamless fields. */
import { decodeI8, decodeU16, decodeU8, GridField, TiledField } from './grid';
import type { LiveTile } from './schema';

export interface LiveData {
  validFrom: Date; stepMinutes: number; steps: number; issuedAt: Date;
  sun: TiledField; precipRate: TiledField; precipType: TiledField; fogTop: TiledField;
  t2m: TiledField; wind10: TiledField; windDir: TiledField; clear?: TiledField;
  /** Sun chance ignoring low cloud (fog/stratus) — used for places above the fog top. */
  sunAboveFog?: TiledField;
  /** 1 where roads are likely icy (2 m temperature ≤ 1 °C after ≥ 0.5 mm in 12 h). */
  ice?: TiledField;
}

export function liveData(tiles: LiveTile[]): LiveData {
  const m = (f: (t: LiveTile) => GridField) => new TiledField(new Map(tiles.map((t) => [t.tile, f(t)])));
  const hg = (t: LiveTile) => ({ lat0: t.grid.lat0, lon0: t.grid.lon0, dLat: t.hourly.gridStep, dLon: t.hourly.gridStep, nLat: t.hourly.nLat, nLon: t.hourly.nLon });
  // The newest tile sets the clock; older neighbours are shifted onto it step by step.
  const first = [...tiles].sort((a, b) => Date.parse(b.validFrom) - Date.parse(a.validFrom))[0];
  const ref = first ? Date.parse(first.validFrom) : 0;
  const off = (t: LiveTile) => Math.round((Date.parse(t.validFrom) - ref) / (t.stepMinutes * 60_000));
  const hoff = (t: LiveTile) => Math.round((Date.parse(t.validFrom) - ref) / 3_600_000);
  const all = (k: string) => tiles.length > 0 && tiles.every((t) => (t.fields as Record<string, unknown>)[k]);
  const f = (t: LiveTile, k: string) => (t.fields as Record<string, string>)[k]!;
  return {
    validFrom: new Date(first?.validFrom ?? 0), issuedAt: new Date(first?.issuedAt ?? 0),
    stepMinutes: first?.stepMinutes ?? 15, steps: first?.steps ?? 21,
    sun: m((t) => new GridField(t.grid, decodeU8(t.fields.sunProb), t.steps, 255, off(t))),
    precipRate: m((t) => new GridField(t.grid, decodeU8(t.fields.precipRate), t.steps, null, off(t))),
    precipType: m((t) => new GridField(t.grid, decodeU8(t.fields.precipType), t.steps, null, off(t))),
    fogTop: m((t) => new GridField(t.grid, decodeU16(t.fields.fogTopM), 1, null)),
    t2m: m((t) => new GridField(hg(t), decodeI8(t.hourly.t2m), t.hourly.hours, null, hoff(t))),
    wind10: m((t) => new GridField(hg(t), decodeU8(t.hourly.wind10), t.hourly.hours, null, hoff(t))),
    windDir: m((t) => new GridField(hg(t), decodeU8(t.hourly.windDir), t.hourly.hours, null, hoff(t))),
    clear: all('clearProb') ? m((t) => new GridField(t.grid, decodeU8(f(t, 'clearProb')), t.steps, null, off(t))) : undefined,
    sunAboveFog: all('sunProbAboveFog') ? m((t) => new GridField(t.grid, decodeU8(f(t, 'sunProbAboveFog')), t.steps, 255, off(t))) : undefined,
    ice: all('roadIce') ? m((t) => new GridField(t.grid, decodeU8(f(t, 'roadIce')), 1, null)) : undefined,
  };
}

/** True once `now` is past the last live step: windows would otherwise be drawn from stale data. */
export function liveExpired(live: LiveData, now: Date): boolean {
  return now.getTime() >= live.validFrom.getTime() + live.steps * live.stepMinutes * 60_000;
}
