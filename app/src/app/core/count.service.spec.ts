import { TestBed } from '@angular/core/testing';
import { CountService } from './count.service';

describe('the usage count', () => {
  let sent: any[];
  const service = () => { TestBed.resetTestingModule(); TestBed.configureTestingModule({}); return TestBed.inject(CountService); };
  beforeEach(() => { localStorage.clear(); sent = []; vi.stubGlobal('fetch', vi.fn(async (_: string, o: RequestInit) => { sent.push(JSON.parse(String(o.body))); return new Response(null, { status: 204 }); })); });
  afterEach(() => vi.unstubAllGlobals());

  it('says once a day that the app was opened, and nothing else', async () => {
    const s = service();
    await s.count(new Date('2026-12-14T08:00:00Z'));
    await s.count(new Date('2026-12-14T18:00:00Z'));
    await s.count(new Date('2026-12-21T08:00:00Z'));
    expect(sent).toEqual([{ day: '2026-12-14', age: 0, platform: 'web' }, { day: '2026-12-21', age: 7, platform: 'web' }]);
  });
  it('is silent when switched off, also after a restart', async () => {
    service().set(false);
    await service().count(new Date('2026-12-14T08:00:00Z'));
    expect(sent).toEqual([]);
  });
  it('tries again when the phone was offline', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    const s = service();
    await s.count(new Date('2026-12-14T08:00:00Z'));
    expect(localStorage.getItem('cs.countedDay')).toBeNull();
  });
});
