import { centredBounds, fitPadding, mapStyle, relabel, spotLabelLayer } from './map-style';

describe('map style', () => {
  it('uses the bundled ClearSpot glyphs (Latin, Cyrillic, Arabic) instead of the demo server', () => {
    const s = mapStyle('http://x/tiles/turkey.pmtiles', 'ar', 'https://app.example/fonts');
    expect(s.glyphs).toBe('https://app.example/fonts/{fontstack}/{range}.pbf');
    const fonts = s.layers.filter((l) => l.type === 'symbol').map((l: any) => l.layout['text-font'][0]);
    expect(new Set(fonts)).toEqual(new Set(['cs-semibold', 'cs-regular']));
  });

  it('relabels the map when the language changes', () => {
    const calls: [string, string, unknown][] = [];
    const fake = { getLayer: (id: string) => ({ id }), setLayoutProperty: (id: string, k: string, v: unknown) => calls.push([id, k, v]) };
    relabel(fake as any, 'de');
    expect(calls.map((c) => c[0])).toEqual(['place', 'water-name']);
    expect(JSON.stringify(calls[0][2])).toContain('name:de');
  });

  it('leaves room for the sheet on the side it sits on', () => {
    expect(fitPadding(true, false, 800).left).toBe(460);
    expect(fitPadding(true, true, 800).right).toBe(460);
    expect(fitPadding(true, true, 800).left).toBe(60);
    expect(fitPadding(false, true, 800).bottom).toBe(448); // sheet up to 52 % + margin
  });
});

describe('spot labels', () => {
  it('use a bundled font stack', () => {
    expect((spotLabelLayer().layout as any)['text-font']).toEqual(['cs-semibold']);
  });
});

describe('map theme', () => {
  it('repaints the paper, water and roads for the evening', async () => {
    const { recolor } = await import('./map-style');
    const calls: Record<string, unknown> = {};
    const fake = { getLayer: () => ({}), setPaintProperty: (id: string, k: string, v: unknown) => (calls[`${id}.${k}`] = v) };
    recolor(fake as any, 'dark');
    expect(calls['bg.background-color']).toBe('#1f1c17');
    expect(calls['water.fill-color']).toBe('#173338');
    recolor(fake as any, 'light');
    expect(calls['bg.background-color']).toBe('#f3ecdc');
  });
});

describe('map framing', () => {
  it('keeps the user in the middle of the framed area', () => {
    const b = centredBounds({ lat: 39.98, lon: 32.66 }, [{ lat: 40.0, lon: 32.7 }, { lat: 39.97, lon: 32.65 }]);
    expect((b[0][0] + b[1][0]) / 2).toBeCloseTo(32.66, 6);
    expect((b[0][1] + b[1][1]) / 2).toBeCloseTo(39.98, 6);
    expect(b[1][0]).toBeCloseTo(32.7, 6); // farthest pick still inside
    expect(b[1][1]).toBeCloseTo(40.0, 6);
  });
});
