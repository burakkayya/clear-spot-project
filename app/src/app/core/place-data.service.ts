import { inject, Injectable } from '@angular/core';
import { decodeU8, GridField, liveData, neighborTiles, tileId, type LiveData, type ModelTile, type SeaTile, type Spot } from '@clearspot/engine';
import { DataService } from './data.service';

export interface PlaceData { live: LiveData | null; model: ModelTile | null; sea: SeaTile | null; spot: Spot | null }

/** Loads the files needed for one place (its tile and neighbours) — independent of where the user is. */
@Injectable({ providedIn: 'root' })
export class PlaceDataService {
  private readonly data = inject(DataService);

  async load(lat: number, lon: number, spotId?: string): Promise<PlaceData> {
    const idx = await this.data.index();
    const t0 = tileId(lat, lon);
    const tiles = [t0, ...neighborTiles(t0)].filter((t) => idx.tiles[t]?.live);
    const settle = async <T>(ps: Promise<T>[]) => (await Promise.allSettled(ps)).flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    const lives = await settle(tiles.map((t) => this.data.live(t)));
    const model = idx.tiles[t0]?.model ? await this.data.model(t0).catch(() => null) : null;
    const sea = idx.tiles[t0]?.sea ? await this.data.sea(t0).catch(() => null) : null;
    let spot: Spot | null = null;
    if (spotId && idx.tiles[t0]?.static) spot = (await this.data.spots(t0).catch(() => null))?.spots.find((s) => s.id === spotId) ?? null;
    return { live: lives.length ? liveData(lives) : null, model, sea, spot };
  }

  /** Locate a spot by id among the tiles listed in the index (used for deep links). */
  async findSpot(id: string, near: { lat: number; lon: number }): Promise<Spot | null> {
    const idx = await this.data.index();
    const t0 = tileId(near.lat, near.lon);
    const order = [t0, ...neighborTiles(t0), ...Object.keys(idx.tiles)].filter((t, i, a) => a.indexOf(t) === i && idx.tiles[t]?.static);
    for (const t of order) {
      const s = (await this.data.spots(t).catch(() => null))?.spots.find((x) => x.id === id);
      if (s) return s;
    }
    return null;
  }
}

export function modelValue(m: ModelTile, field: 'blocks' | 'daily', key: 'sunProb' | 'precipProb', index: number, lat: number, lon: number): number {
  const src = field === 'blocks' ? m.blocks.sunProb : (m.daily as any)[key];
  const steps = field === 'blocks' ? m.blocks.dates.length * 3 : m.daily.dates.length;
  return new GridField(m.grid, decodeU8(src), steps, 255).sample(lat, lon, index);
}
