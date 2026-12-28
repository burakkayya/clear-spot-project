import { Injectable } from '@angular/core';
import { TURKEY_BBOX } from '@clearspot/engine';
import { appConfig } from './config';
import type { Lang } from './i18n.service';

export interface Place { name: string; detail: string; lat: number; lon: number; kind: string }

const SHOWN = 8;
/** The same letters whatever the case, the accents or the Turkish i. */
const fold = (s: string) => s.trim().toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '');
const near = (a: Place, b: Place) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * 0.77) * 111 < 0.5; // km; 0.77 = cos 39.5°

/** The typed name comes first, then names that begin with it; a place the map holds in several pieces is listed once. */
export function tidy(q: string, found: Place[]): Place[] {
  const typed = fold(q), rows: Place[] = [];
  const rank = (p: Place) => { const n = fold(p.name); return n === typed ? 0 : n.startsWith(typed) ? 1 : 2; };
  for (const p of [...found].sort((a, b) => rank(a) - rank(b))) {
    if (!rows.some((r) => fold(r.name) === fold(p.name) && (r.detail === p.detail || near(r, p)))) rows.push(p);
    if (rows.length === SHOWN) break;
  }
  return rows;
}

/** Self-hosted Photon (OSM). Only the typed text and the Turkey box are sent — never the user's location. */
@Injectable({ providedIn: 'root' })
export class PhotonService {
  private readonly base = appConfig().photonUrl;

  async search(q: string, lang: Lang, signal?: AbortSignal): Promise<Place[]> {
    const text = q.trim();
    if (text.length < 2) return [];
    // Photon ranks by fame, which buries a station named after a road; stations are asked for on their own.
    const [places, stations] = await Promise.all([
      this.ask(text, lang, '&limit=40&osm_tag=!railway:rail', signal),
      this.ask(text, lang, '&limit=4&osm_tag=railway:station&osm_tag=railway:halt&osm_tag=railway:tram_stop', signal).catch(() => []),
    ]);
    return tidy(text, [...places, ...stations.filter((p) => fold(p.name).includes(fold(text)))]);
  }

  private async ask(text: string, lang: Lang, more: string, signal?: AbortSignal): Promise<Place[]> {
    const pl = ['en', 'de', 'fr'].includes(lang) ? lang : 'default';
    const url = `${this.base}/api?q=${encodeURIComponent(text)}&lang=${pl}&bbox=${TURKEY_BBOX.join(',')}${more}`;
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
