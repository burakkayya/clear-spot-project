import { TestBed } from '@angular/core/testing';
import { DataService, memoryStore } from './data.service';

describe('DataService offline', () => {
  it('serves the last good copy when the network fails, and says it came from the cache', async () => {
    const store = memoryStore();
    const ok = async () => new Response(JSON.stringify({ schema: 1, v: 'saved' }));
    TestBed.configureTestingModule({});
    const first = TestBed.inject(DataService);
    first.configure({ baseUrl: 'http://x', fetchFn: ok as typeof fetch, store });
    expect((await first.json<any>('v1/index.json', true)).v).toBe('saved');
    await first.flushStore();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const second = TestBed.inject(DataService); // a fresh app start with no network
    second.configure({ baseUrl: 'http://x', fetchFn: (async () => { throw new TypeError('offline'); }) as typeof fetch, store });
    expect((await second.json<any>('v1/index.json', true)).v).toBe('saved');
    expect(second.servedFromCache()).toBe(true);
  });
});
