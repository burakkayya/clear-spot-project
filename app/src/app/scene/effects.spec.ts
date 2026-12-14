import { cloudShadowCount, precipParticles, seaLook, seabedVisibility, windStreaks } from './effects';

const sea = (o: Partial<Parameters<typeof seaLook>[0]> = {}) =>
  seaLook({ cls: 'calm', swellH: 0.2, windSeaH: 0.1, periodS: 6, dirDeg: 200, clarity: 80, foam: 0, ...o });

describe('sea look from data', () => {
  it('keeps a glassy sea almost still', () => {
    const l = sea({ cls: 'glassy', swellH: 0.04, windSeaH: 0.02 });
    expect(Math.max(...l.layers.map((x) => x.amplitude))).toBeLessThanOrEqual(0.03);
  });
  it('derives swell wavelength from the period (deep water)', () => {
    expect(sea({ periodS: 6 }).layers[0].wavelength).toBeCloseTo((9.81 * 36) / (2 * Math.PI), 1);
  });
  it('whitens a rough sea', () => {
    expect(sea({ cls: 'rough', swellH: 1.2, windSeaH: 0.8, foam: 70 }).foam).toBeGreaterThan(0.5);
  });
  it('sees the bottom better in clear water (Beer–Lambert)', () => {
    expect(seabedVisibility(90, 5)).toBeGreaterThan(seabedVisibility(30, 5));
    expect(seabedVisibility(90, 1)).toBeGreaterThan(seabedVisibility(90, 10));
  });
});

describe('weather particles', () => {
  it('draws nothing without precipitation or wind', () => {
    expect(precipParticles(0, 1, 'mid').count).toBe(0);
    expect(windStreaks(1.5, 'mid')).toBe(0);
  });
  it('scales with intensity and switches to snow', () => {
    expect(precipParticles(80, 1, 'mid').count).toBeGreaterThan(precipParticles(10, 1, 'mid').count);
    expect(precipParticles(20, 2, 'mid').kind).toBe('snow');
  });
  it('casts more cloud shadows when the sun is unlikely', () => {
    expect(cloudShadowCount(0.95)).toBe(0);
    expect(cloudShadowCount(0.2)).toBeGreaterThan(cloudShadowCount(0.7));
  });
});

describe('sun shafts', () => {
  it('need the sun above the horizon and some sunshine', async () => {
    const { sunShafts } = await import('./effects');
    expect(sunShafts(0.9, -2).count).toBe(0);
    expect(sunShafts(0.1, 30).count).toBe(0);
    expect(sunShafts(0.6, 30).count).toBeGreaterThan(0);
  });
  it('are most striking through broken cloud, softer under a clear sky', async () => {
    const { sunShafts } = await import('./effects');
    expect(sunShafts(0.6, 30).intensity).toBeGreaterThan(sunShafts(1, 30).intensity);
    expect(sunShafts(1, 30).intensity).toBeGreaterThan(0);
  });
});

describe('wind around buildings', () => {
  const box = { x: 0, z: 0, hw: 10, hd: 10, h: 20 };
  it('pushes air out of a building', async () => {
    const { flowAt } = await import('./effects');
    const f = flowAt(2, 0, { x: 1, z: 0 }, [box]);
    expect(Math.abs(f.x) + Math.abs(f.z)).toBeGreaterThan(0);
    expect(f.inside).toBe(true);
  });
  it('slows down in the lee and is free in the open', async () => {
    const { flowAt } = await import('./effects');
    const lee = flowAt(25, 0, { x: 1, z: 0 }, [box]);   // downwind of the building
    const open = flowAt(-60, 40, { x: 1, z: 0 }, [box]);
    expect(lee.speed).toBeLessThan(0.7);
    expect(open.speed).toBeCloseTo(1, 5);
  });
  it('bends sideways around the windward face', async () => {
    const { flowAt } = await import('./effects');
    const f = flowAt(-12, 6, { x: 1, z: 0 }, [box]);   // just upwind, north half
    expect(f.z).toBeGreaterThan(0.1);                  // deflected away from the centre line
  });
});
