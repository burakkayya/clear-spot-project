import { Injectable } from '@angular/core';
import type { IndexFile, LightTile, LiveTile, Metrics, ModelTile, SeaTile, SpotsTile, TravelHeader } from '@clearspot/engine';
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

/** Where the last good copy of each data file lives between app starts. */
export interface DataStore { get(path: string): Promise<ArrayBuffer | null>; put(path: string, buf: ArrayBuffer): Promise<void> }

export function memoryStore(): DataStore {
  const m = new Map<string, ArrayBuffer>();
  return { get: async (p) => m.get(p) ?? null, put: async (p, b) => void m.set(p, b) };
}

/** Cache Storage (web and the Capacitor WebView); falls back to memory where it is missing. */
function cacheStore(): DataStore {
  if (typeof caches === 'undefined') return memoryStore();
  const key = (p: string) => `https://clearspot.local/${p}`;
  const open = () => caches.open('clearspot-data-v1');
  return {
    get: async (p) => { try { const r = await (await open()).match(key(p)); return r ? await r.arrayBuffer() : null; } catch { return null; } },
    put: async (p, b) => { try { await (await open()).put(key(p), new Response(b)); } catch { /* quota or private mode */ } },
  };
}

/** Downloads tile files (never sends the user's location). Keeps an in-memory cache per URL and the last good copy on disk. */
@Injectable({ providedIn: 'root' })
export class DataService {
  private baseUrl = appConfig().dataBaseUrl;
  private fetchFn: typeof fetch = (...a) => fetch(...a);
  private store: DataStore = cacheStore();
  private cache = new Map<string, Promise<unknown>>();
  private writes: Promise<void>[] = [];
  private fromStore = false;

  configure(opts: { baseUrl?: string; fetchFn?: typeof fetch; store?: DataStore }): void {
    if (opts.baseUrl) this.baseUrl = opts.baseUrl;
    if (opts.fetchFn) this.fetchFn = opts.fetchFn;
    if (opts.store) this.store = opts.store;
    this.cache.clear();
  }

  /** True when any file since the last `resetCacheFlag()` came from the saved copy instead of the network. */
  servedFromCache(): boolean { return this.fromStore; }
  resetCacheFlag(): void { this.fromStore = false; }
  async flushStore(): Promise<void> { await Promise.all(this.writes); this.writes = []; }

  private async raw(path: string): Promise<ArrayBuffer> {
    let buf: ArrayBuffer;
    try {
      const res = await this.fetchFn(`${this.baseUrl}/${path}`);
      if (!res.ok) throw new Error(`${res.status} ${path}`);
      buf = await res.arrayBuffer();
      this.writes.push(this.store.put(path, buf.slice(0)));
    } catch (err) {
      const saved = await this.store.get(path);
      if (!saved) throw err;
      this.fromStore = true;
      buf = saved;
    }
    return path.endsWith('.gz') ? gunzip(buf) : buf;
  }

  json<T>(path: string, fresh = false): Promise<T> {
    if (fresh || !this.cache.has(path)) {
      const prev = this.cache.get(path) as Promise<T> | undefined;
      const p = this.raw(path).then((b) => JSON.parse(new TextDecoder().decode(b)) as T)
        .catch((err) => (prev ? prev : Promise.reject(err))); // keep the last good copy in memory too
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
  light = (t: string) => this.json<LightTile>(`v1/light/${t}.json.gz`);
  travelHeader = (t: string) => this.json<TravelHeader>(`v1/travel/${t}.json`);
  travelBody = (t: string) => this.bytes(`v1/travel/${t}.bin.gz`);
  metrics = () => this.json<Metrics>('v1/verify/metrics.json', true);
  url = (path: string) => `${this.baseUrl}/${path}`;
}
