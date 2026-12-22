import { pickQuality } from './quality';

describe('scene quality', () => {
  const real = HTMLCanvasElement.prototype.getContext;
  afterEach(() => { HTMLCanvasElement.prototype.getContext = real; });
  const webgl = (on: boolean) => { HTMLCanvasElement.prototype.getContext = (() => (on ? {} : null)) as unknown as typeof real; };

  it('gives low-memory phones the lighter scene and everyone else the full one', () => {
    webgl(true);
    expect(pickQuality(null, { deviceMemory: 2 })).toBe('low');
    expect(pickQuality(null, { deviceMemory: 4 })).toBe('mid');
    expect(pickQuality(null, { deviceMemory: 8 })).toBe('high');
    expect(pickQuality(null, {})).toBe('high');
  });
  it('lets the setting win and falls back to 2D without WebGL', () => {
    webgl(false);
    expect(pickQuality('high', { deviceMemory: 1 })).toBe('high');
    expect(pickQuality(null, {})).toBe('2d');
  });
});
