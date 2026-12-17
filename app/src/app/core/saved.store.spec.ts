import { TestBed } from '@angular/core/testing';
import { SavedStore } from './saved.store';

describe('SavedStore plans', () => {
  it('keeps one plan per place and day', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    const store = TestBed.inject(SavedStore);
    await store.load();
    await store.addPlan('osm-n1', '2026-12-20');
    await store.addPlan('osm-n1', '2026-12-20');
    expect(store.plans().map((p) => p.id)).toEqual(['osm-n1@2026-12-20']);
  });
});
