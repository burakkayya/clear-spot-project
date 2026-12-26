import { Injectable, signal } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import type { Anchor } from './day-plan';

export type KeptRole = 'home' | 'work';
const KEY = 'cs.anchors', STARTED = 'cs.started';

/** Where someone spends the day: home and work. Only on the device. */
@Injectable({ providedIn: 'root' })
export class AnchorStore {
  readonly list = signal<Anchor[]>([]);
  /** The first question was answered or skipped. */
  readonly started = signal(false);
  private loaded: Promise<void> | null = null;

  load(): Promise<void> {
    return (this.loaded ??= (async () => {
      const read = async (key: string) => { try { return (await Preferences.get({ key })).value; } catch { return null; } };
      try { this.list.set(JSON.parse((await read(KEY)) ?? '[]')); } catch { /* unreadable: start empty */ }
      this.started.set((await read(STARTED)) === '1' || this.list().length > 0);
    })());
  }

  get(role: KeptRole): Anchor | null { return this.list().find((a) => a.role === role) ?? null; }

  async set(role: KeptRole, p: { name: string; lat: number; lon: number }): Promise<void> {
    await this.load();
    const rest = this.list().filter((a) => a.role !== role), next: Anchor = { role, name: p.name, lat: p.lat, lon: p.lon };
    await this.write(role === 'home' ? [next, ...rest] : [...rest, next]);
    await this.start();
  }

  async remove(role: KeptRole): Promise<void> {
    await this.load();
    await this.write(this.list().filter((a) => a.role !== role));
  }

  async start(): Promise<void> {
    this.started.set(true);
    await Preferences.set({ key: STARTED, value: '1' });
  }

  private async write(list: Anchor[]): Promise<void> {
    this.list.set(list);
    await Preferences.set({ key: KEY, value: JSON.stringify(list) });
  }
}
