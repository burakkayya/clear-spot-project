import { TestBed } from '@angular/core/testing';
import { AnchorStore } from './anchors.store';

const fresh = () => { TestBed.resetTestingModule(); TestBed.configureTestingModule({}); return TestBed.inject(AnchorStore); };

describe('AnchorStore', () => {
  beforeEach(() => localStorage.clear());
  it('keeps one home and one work, home first, across starts', async () => {
    const s = fresh();
    await s.set('work', { name: 'Kızılay', lat: 39.92, lon: 32.85 });
    await s.set('home', { name: 'Çankaya', lat: 39.9, lon: 32.86 });
    await s.set('home', { name: 'Bahçelievler', lat: 39.92, lon: 32.82 });
    const again = fresh();
    await again.load();
    expect(again.list().map((a) => [a.role, a.name])).toEqual([['home', 'Bahçelievler'], ['work', 'Kızılay']]);
    expect(again.started()).toBe(true);
  });
  it('asks nothing twice, even after "not now"', async () => {
    const s = fresh();
    await s.load();
    expect(s.started()).toBe(false);
    await s.start();
    const again = fresh();
    await again.load();
    expect(again.started()).toBe(true);
    expect(again.list()).toEqual([]);
  });
});
