import { gzipSync, strToU8 } from 'fflate';
import { makeTexts, once, parseData, runnerState, when } from './runner-lib';

describe('background runner helpers', () => {
  it('fills templates like the app does, with an English fallback', () => {
    const tx = makeTexts({ 'notify.sunny': '{name}: güneşli {span}' }, { 'notify.rain': '{name}: rain' }, 'tr');
    expect(tx.t('notify.sunny', { name: 'Kafe', span: '12:00–13:00' })).toBe('Kafe: güneşli 12:00–13:00');
    expect(tx.t('notify.rain', { name: 'Kafe' })).toBe('Kafe: rain');
    expect(tx.range('12:00', '13:00')).toBe('⁦12:00–13:00⁩');
  });
  it('reads gzipped and plain data files', () => {
    const obj = { schema: 1, ok: true };
    expect(parseData('v1/live/t39_32.json.gz', gzipSync(strToU8(JSON.stringify(obj))).buffer as ArrayBuffer)).toEqual(obj);
    expect(parseData('v1/index.json', strToU8(JSON.stringify(obj)).buffer as ArrayBuffer)).toEqual(obj);
  });
  it('keeps only what the runner needs from the app state', () => {
    const s = runnerState({ baseUrl: 'http://x', enabled: true, locale: 'tr', lang: 'tr', platform: 'android', morning: '08:30',
      anchors: [{ role: 'home', name: 'Ev', lat: 39.9, lon: 32.8 }],
      places: [{ id: 'osm-n1', name: 'Kafe', lat: 39.9, lon: 32.8, savedAt: '2026-12-14', kind: 'park' } as any], plans: [],
      dict: { 'notify.sunny': 'a', 'home.go': 'b', 'plan.trend': 'c' }, en: { 'notify.rain': 'r', 'site.today': 'x' } });
    expect(s.places).toEqual([{ id: 'osm-n1', name: 'Kafe', lat: 39.9, lon: 32.8 }]);
    expect(Object.keys(s.templates).sort()).toEqual(['notify.sunny', 'plan.trend']);
    expect(Object.keys(s.fallback)).toEqual(['notify.rain']);
    expect([s.anchors.length, s.morning]).toEqual([1, '08:30']);
  });
  it('fetches each file once', async () => {
    let n = 0;
    const get = once(async (p: string) => { n++; return p; });
    await Promise.all([get('a'), get('a'), get('b')]);
    expect(n).toBe(2);
  });
  it('writes the wall clock for Android and a date for iOS', () => {
    const at = new Date('2026-12-15T05:30:00Z'), wall = new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString();
    expect(when(at, 'android')).toBe(wall);
    expect(when(at, 'ios')).toBe(at);
  });
});
