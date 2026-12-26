/** Travel time lookup from the monthly OSRM tables, with a distance fallback. */
import type { TravelHeader } from './schema';
import { istanbulMinutes } from './time';

export class TravelTable {
  private dest = new Map<string, number>();
  constructor(readonly header: TravelHeader, readonly body: Uint8Array) {
    header.dests.forEach((id, k) => this.dest.set(id, k));
  }
  /** Minutes from the origin cell, `Infinity` when the road network cannot reach the spot, null when not covered. */
  minutes(lat: number, lon: number, spotId: string): number | null {
    const { lat0, lon0, d, nLat, nLon } = this.header.origins;
    const i = Math.floor((lat - lat0) / d), j = Math.floor((lon - lon0) / d);
    const k = this.dest.get(spotId);
    if (k === undefined || i < 0 || j < 0 || i >= nLat || j >= nLon) return null;
    const v = this.body[(i * nLon + j) * this.header.dests.length + k];
    return v === this.header.unreachable ? Infinity : v;
  }
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

const WALK_KMH = 4.5, DETOUR = 1.3;
/** Up to this many minutes people walk instead of taking the car. */
export const WALK_MAX_MIN = 20;
/** On foot, from the straight line plus the usual detour of streets and paths. */
export const walkMinutes = (lat1: number, lon1: number, lat2: number, lon2: number) =>
  Math.round(((haversineKm(lat1, lon1, lat2, lon2) * DETOUR) / WALK_KMH) * 60);

export const fallbackMinutes = (lat1: number, lon1: number, lat2: number, lon2: number) =>
  Math.round(((haversineKm(lat1, lon1, lat2, lon2) * 1.4) / 45) * 60);

export function timeOfDayFactor(date: Date): number {
  const m = istanbulMinutes(date);
  if ((m >= 450 && m < 570) || (m >= 1020 && m < 1170)) return 1.3;
  if (m >= 1320 || m < 360) return 0.9;
  return 1.0;
}

export const travelRange = (min: number): [number, number] => [Math.round(min * 0.8), Math.round(min * 1.2)];
