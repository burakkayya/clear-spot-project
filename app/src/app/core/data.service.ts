import { Injectable } from '@angular/core';
import type { IndexFile, LiveTile, Metrics, ModelTile, SeaTile, SpotsTile, TravelHeader } from '@clearspot/engine';
import { appConfig } from './config';

export type Freshness = 'fresh' | 'stale' | 'missing';
const STALE_MS = 60 * 60_000;

export function freshness(issuedAt: string | undefined, now = new Date()): Freshness {
  if (!issuedAt) return 'missing';
  return now.getTime() - new Date(issuedAt).getTime() > STALE_MS ? 'stale' : 'fresh';
}

async function gunzip(buf: ArrayBuffer): Promise<ArrayBuffer> {
  return new Response(new Response(buf).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** Downloads tile files (never sends the user's location). Keeps an in-memory cache per URL. */
@Injectable({ providedIn: 'root' })
export class DataService {
  private baseUrl = appConfig().dataBaseUrl;
  private fetchFn: typeof fetch = (...a) => fetch(...a);
  private cache = new Map<string, Promise<unknown>>();

  configure(opts: { baseUrl?: string; fetchFn?: typeof fetch }): void {
    if (opts.baseUrl) this.baseUrl = opts.baseUrl;
    if (opts.fetchFn) this.fetchFn = opts.fetchFn;
    this.cache.clear();
  }

  private async raw(path: string): Promise<ArrayBuffer> {
    const res = await this.fetchFn(`${this.baseUrl}/${path}`);
    if (!res.ok) throw new Error(`${res.status} ${path}`);
    const buf = await res.arrayBuffer();
    return path.endsWith('.gz') ? gunzip(buf) : buf;
  }

  json<T>(path: string, fresh = false): Promise<T> {
    if (fresh || !this.cache.has(path)) {
      const p = this.raw(path).then((b) => JSON.parse(new TextDecoder().decode(b)) as T);
      p.catch(() => this.cache.delete(path));
      this.cache.set(path, p);
    }
    return this.cache.get(path) as Promise<T>;
  }

  async bytes(path: string): Promise<Uint8Array> {
    return new Uint8Array(await this.raw(path));
  }

  index = () => this.json<IndexFile>('v1/index.json', true);
  live = (t: string) => this.json<LiveTile>(`v1/live/${t}.json.gz`, true);
  model = (t: string) => this.json<ModelTile>(`v1/model/${t}.json.gz`);
  sea = (t: string) => this.json<SeaTile>(`v1/sea/${t}.json.gz`);
  spots = (t: string) => this.json<SpotsTile>(`v1/static/${t}/spots.json.gz`);
  travelHeader = (t: string) => this.json<TravelHeader>(`v1/travel/${t}.json`);
  travelBody = (t: string) => this.bytes(`v1/travel/${t}.bin.gz`);
  metrics = () => this.json<Metrics>('v1/verify/metrics.json', true);
  url = (path: string) => `${this.baseUrl}/${path}`;
}
