import { Injectable } from '@angular/core';
import { TURKEY_BBOX } from '@clearspot/engine';
import { appConfig } from './config';
import type { Lang } from './i18n.service';

export interface Place { name: string; detail: string; lat: number; lon: number; kind: string }

/** Self-hosted Photon (OSM). Only the typed text and the Turkey box are sent — never the user's location. */
@Injectable({ providedIn: 'root' })
export class PhotonService {
  private readonly base = appConfig().photonUrl;

  async search(q: string, lang: Lang, signal?: AbortSignal): Promise<Place[]> {
    const text = q.trim();
    if (text.length < 2) return [];
    const pl = ['en', 'de', 'fr'].includes(lang) ? lang : 'default';
    const url = `${this.base}/api?q=${encodeURIComponent(text)}&limit=8&lang=${pl}&bbox=${TURKEY_BBOX.join(',')}`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`photon ${res.status}`);
    const json = await res.json();
    return (json.features ?? []).map((f: any) => {
      const p = f.properties ?? {};
      const detail = [p.street, p.district, p.city, p.state].filter((x: string | undefined, i: number, a: unknown[]) => x && a.indexOf(x) === i && x !== p.name).join(', ');
      return { name: p.name ?? p.street ?? '?', detail, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], kind: `${p.osm_key}:${p.osm_value}` };
    });
  }
}
