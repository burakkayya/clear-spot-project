import { TestBed } from '@angular/core/testing';
import { PhotonService, tidy, type Place } from './photon.service';

const place = (name: string, detail: string, lat: number, lon: number, kind = 'place:suburb'): Place => ({ name, detail, lat, lon, kind });

describe('tidying search results', () => {
  it('lists a place once, however many pieces the map has it in', () => {
    const rail = [40.212, 40.223, 40.236].map((lat) => place('Ankara - İstanbul yüksek hızlı demiryolu', 'Bilecik-Eskişehir Yolu, Bilecik', lat, 30.032));
    expect(tidy('istanbul yolu', rail)).toEqual([rail[0]]);
    const park = place('Göksu Parkı', 'Göksu, Ankara', 39.993, 32.651), road = place('Göksu Parkı', '1.TBMM Caddesi, Göksu, Etimesgut, Ankara', 39.99, 32.65);
    expect(tidy('göksu', [park, road])).toEqual([park]);
  });
  it('keeps branches of the same name apart', () => {
    const a = place('Starbucks', 'İran Caddesi, Çankaya, Ankara', 39.899, 32.863), b = place('Starbucks', 'Atatürk Bulvarı, Çankaya, Ankara', 39.92, 32.854);
    expect(tidy('starbucks', [a, b])).toEqual([a, b]);
  });
  it('puts the exact name first, whatever the case or the Turkish letters', () => {
    const airport = place('İstanbul Havalimanı', 'Yeniköy, İstanbul', 41.275, 28.732), station = place('İstanbul Yolu', 'Yenimahalle, Ankara', 39.98, 32.663);
    for (const q of ['İstanbul Yolu', 'istanbul yolu', 'ISTANBUL YOLU ', 'istanbul yo']) expect(tidy(q, [airport, station]).map((p) => p.name)).toEqual(['İstanbul Yolu', 'İstanbul Havalimanı']);
  });
  it('shows eight at most', () => {
    expect(tidy('x', Array.from({ length: 30 }, (_, i) => place(`Park ${i}`, '', 39 + i / 10, 32))).length).toBe(8);
  });
});

describe('PhotonService', () => {
  const feature = (name: string, lat: number, lon: number) => ({ properties: { name, city: 'Ankara', osm_key: 'railway', osm_value: 'station' }, geometry: { coordinates: [lon, lat] } });
  const serve = (reply: (url: URL) => Response) => {
    const urls: URL[] = [], real = globalThis.fetch;
    globalThis.fetch = (async (u: string) => { urls.push(new URL(u)); return reply(new URL(u)); }) as typeof fetch;
    return { urls, restore: () => { globalThis.fetch = real; } };
  };
  const stations = (u: URL) => u.searchParams.getAll('osm_tag').includes('railway:station');

  it('finds a station that better known places would push off the list, without sending where the user is', async () => {
    const net = serve((u) => new Response(JSON.stringify({ features: stations(u) ? [feature('İstanbul Yolu', 39.98, 32.66), feature('Yolboyu', 38, 30)] : [feature('İstanbul Havalimanı', 41.27, 28.73)] })));
    try {
      expect((await TestBed.inject(PhotonService).search('İstanbul Yolu', 'tr')).map((p) => p.name)).toEqual(['İstanbul Yolu', 'İstanbul Havalimanı']);
      for (const u of net.urls) expect([...u.searchParams.keys()].filter((k) => k === 'lat' || k === 'lon')).toEqual([]);
    } finally { net.restore(); }
  });
  it('still answers when only the station search fails', async () => {
    const net = serve((u) => (stations(u) ? new Response('', { status: 500 }) : new Response(JSON.stringify({ features: [feature('Kızılay', 39.92, 32.85)] }))));
    try { expect((await TestBed.inject(PhotonService).search('Kızılay', 'tr')).length).toBe(1); } finally { net.restore(); }
  });
});
