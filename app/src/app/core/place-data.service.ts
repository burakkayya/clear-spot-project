import { inject, Injectable } from '@angular/core';
import { cityMagAt, lightData, neighborTiles, tileId, type Spot } from '@clearspot/engine';
import { loadPlace, type PlaceData as PlaceFiles } from './notify.core';
import { DataService } from './data.service';

/** `cityMag`: brightness of the clear, moonless sky there (mag/arcsec²), null without data. */
export interface PlaceData extends PlaceFiles { cityMag: number | null }
export { modelValue } from './notify.core';

/** Loads the files needed for one place (its tile and neighbours) — independent of where the user is. */
@Injectable({ providedIn: 'root' })
export class PlaceDataService {
  private readonly data = inject(DataService);

  async load(lat: number, lon: number, spotId?: string): Promise<PlaceData> {
    const [files, cityMag] = await Promise.all([
      loadPlace((path) => this.data.json(path, path === 'v1/index.json' || path.startsWith('v1/live/')), lat, lon, spotId),
      this.data.light(tileId(lat, lon)).then((t) => cityMagAt(lightData([t]), lat, lon), () => null),
    ]);
    return { ...files, cityMag };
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
