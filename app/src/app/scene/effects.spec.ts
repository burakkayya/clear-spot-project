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
