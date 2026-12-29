import { liveData, type LiveTile, type ModelTile } from '@clearspot/engine';
import liveTile from '../../../../contracts/fixtures/live.t39_32.json';
import modelTile from '../../../../contracts/fixtures/model.t39_32.json';
import { cloudAt } from './cloud';

const P = [39.93, 32.85] as const;
const bytes = (b64: string, v: number) => btoa(String.fromCharCode(...new Uint8Array(atob(b64).length).fill(v)));
const live = (sun: number) => {
  const t = structuredClone(liveTile) as unknown as LiveTile;
  t.fields.sunProb = bytes(t.fields.sunProb, sun);
  t.fields.precipRate = bytes(t.fields.precipRate, 0);
  return liveData([t]);
};
const model = (sun: number) => {
  const t = structuredClone(modelTile) as unknown as ModelTile;
  t.hours!.sunProb = bytes(t.hours!.sunProb, sun);
  return t;
};
const NOW = new Date('2026-12-14T09:20:00Z'), LATER = new Date('2026-12-15T09:20:00Z');

describe('cloud over a place', () => {
  it('follows the live forecast while it lasts', () => {
    expect(cloudAt({ live: live(0), model: model(100) }, ...P, NOW)).toBe(1);
    expect(cloudAt({ live: live(50), model: model(100) }, ...P, NOW)).toBe(0.4);
    expect(cloudAt({ live: live(100), model: model(0) }, ...P, NOW)).toBe(0);
  });
  it('then the hourly forecast', () => {
    expect(cloudAt({ live: live(100), model: model(0) }, ...P, LATER)).toBe(1);
    expect(cloudAt({ live: null, model: model(100) }, ...P, LATER)).toBe(0);
  });
  it('is unknown past both, at night and without data', () => {
    expect(cloudAt({ live: live(0), model: model(0) }, ...P, new Date('2026-12-20T09:20:00Z'))).toBeNull();
    expect(cloudAt({ live: null, model: model(255) }, ...P, LATER)).toBeNull();
    expect(cloudAt({ live: null, model: null }, ...P, NOW)).toBeNull();
  });
});
