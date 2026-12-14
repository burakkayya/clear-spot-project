import { TestBed } from '@angular/core/testing';
import { DataService, freshness } from './data.service';

describe('freshness', () => {
  const now = new Date('2026-12-14T11:00:00Z');
  it('is fresh within an hour, stale after, missing without a time', () => {
    expect(freshness('2026-12-14T10:15:00Z', now)).toBe('fresh');
    expect(freshness('2026-12-14T09:00:00Z', now)).toBe('stale');
    expect(freshness(undefined, now)).toBe('missing');
  });
});

describe('DataService', () => {
  it('reads plain and gzipped JSON from the data base URL', async () => {
    const body = JSON.stringify({ schema: 1, hello: 'world' });
    const gz = await new Response(new Response(body).body!.pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    const seen: string[] = [];
    const fake = async (url: string) => { seen.push(url); return new Response(url.endsWith('.gz') ? gz : body); };
    TestBed.configureTestingModule({});
    const data = TestBed.inject(DataService);
    data.configure({ baseUrl: 'http://x', fetchFn: fake as typeof fetch });
    expect((await data.json<any>('v1/index.json')).hello).toBe('world');
    expect((await data.json<any>('v1/live/t39_32.json.gz')).hello).toBe('world');
    expect(seen).toEqual(['http://x/v1/index.json', 'http://x/v1/live/t39_32.json.gz']);
  });
});
