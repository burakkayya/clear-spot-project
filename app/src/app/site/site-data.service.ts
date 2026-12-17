import { isPlatformServer } from '@angular/common';
import { inject, Injectable, InjectionToken, makeStateKey, PLATFORM_ID, TransferState } from '@angular/core';
import { DataService } from '../core/data.service';

/** Server-only file reader (provided in app.config.server.ts) so Node APIs never reach the browser bundle. */
export const SITE_FILE_READER = new InjectionToken<(path: string) => Promise<unknown>>('SITE_FILE_READER');

/** Reads tile files from disk while prerendering (CLEARSPOT_DATA_DIR) and over HTTP in the browser; hands the page model over via TransferState. */
@Injectable({ providedIn: 'root' })
export class SiteDataService {
  private readonly server = isPlatformServer(inject(PLATFORM_ID));
  private readonly state = inject(TransferState);
  private readonly data = inject(DataService);
  private readonly readFile = inject(SITE_FILE_READER, { optional: true });

  async json<T>(path: string): Promise<T | null> {
    try {
      if (this.server) return this.readFile ? ((await this.readFile(path)) as T) : null;
      return await this.data.json<T>(path);
    } catch {
      return null;
    }
  }

  /** Compute once on the server, reuse on the client during hydration. */
  async model<T>(key: string, build: () => Promise<T>): Promise<T> {
    const k = makeStateKey<T>(key);
    if (this.state.hasKey(k)) return this.state.get(k, null as T);
    const v = await build();
    if (this.server) this.state.set(k, v);
    return v;
  }
}

export function siteUrl(): string {
  return ((globalThis as any).process?.env?.['CLEARSPOT_SITE_URL'] as string | undefined) ?? 'https://clearspot.example';
}
