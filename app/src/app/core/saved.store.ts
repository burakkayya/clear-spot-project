import { Injectable, signal } from '@angular/core';
import { Preferences } from '@capacitor/preferences';

export interface SavedPlace { id: string; name: string; lat: number; lon: number; kind?: string; savedAt: string }
export interface Plan { id: string; placeId: string; date: string }

/** Saved places and plans live only on the device. */
@Injectable({ providedIn: 'root' })
export class SavedStore {
  readonly places = signal<SavedPlace[]>([]);
  readonly plans = signal<Plan[]>([]);
  private loaded: Promise<void> | null = null;

  load(): Promise<void> {
    return (this.loaded ??= (async () => {
      const read = async <T>(key: string): Promise<T[]> => {
        try { return JSON.parse((await Preferences.get({ key })).value ?? '[]'); } catch { return []; }
      };
      this.places.set(await read<SavedPlace>('cs.saved'));
      this.plans.set(await read<Plan>('cs.plans'));
    })());
  }

  private async persist(): Promise<void> {
    await Preferences.set({ key: 'cs.saved', value: JSON.stringify(this.places()) });
    await Preferences.set({ key: 'cs.plans', value: JSON.stringify(this.plans()) });
  }

  isSaved(id: string): boolean { return this.places().some((p) => p.id === id); }

  async add(p: Omit<SavedPlace, 'savedAt'>): Promise<void> {
    await this.load();
    if (this.isSaved(p.id)) return;
    this.places.update((l) => [{ ...p, savedAt: new Date().toISOString() }, ...l]);
    await this.persist();
  }

  async remove(id: string): Promise<void> {
    await this.load();
    this.places.update((l) => l.filter((p) => p.id !== id));
    this.plans.update((l) => l.filter((p) => p.placeId !== id));
    await this.persist();
  }

  async addPlan(placeId: string, date: string): Promise<void> {
    await this.load();
    const id = `${placeId}@${date}`;
    if (this.plans().some((p) => p.id === id)) return;
    this.plans.update((l) => [...l, { id, placeId, date }].sort((a, b) => a.date.localeCompare(b.date)));
    await this.persist();
  }

  async removePlan(id: string): Promise<void> {
    this.plans.update((l) => l.filter((p) => p.id !== id));
    await this.persist();
  }
}
