import { parseStamp } from '../../core/istanbul';
import { fitLines } from './meet-picture';
import { meetLink } from './meet.service';

describe('an invitation', () => {
  const at = new Date('2026-12-27T09:40:00Z');
  it('carries the place and the time in Turkey', () => {
    expect(meetLink({ id: 'osm-n1002', name: 'Dikmen', lat: 39.87, lon: 32.83, spot: true, at }, 'https://x.test')).toBe('https://x.test/place/osm-n1002?at=2026-12-27T12:40&meet=1');
    const point = new URL(meetLink({ id: 'pt-1', name: 'Kahve & Kitap', lat: 39.9208, lon: 32.8541, spot: false, at }, 'https://x.test'));
    expect(Object.fromEntries(point.searchParams)).toEqual({ lat: '39.92080', lon: '32.85410', name: 'Kahve & Kitap', at: '2026-12-27T12:40', meet: '1' });
  });
  it('reads the time back and ignores nonsense', () => {
    expect(parseStamp('2026-12-27T12:40')).toEqual(at);
    for (const bad of [undefined, '', 'tomorrow', '2026-12-27', '2026-99-99T99:99']) expect(parseStamp(bad)).toBeNull();
  });
  it('fits long names in two lines', () => {
    const measure = (s: string) => s.length;
    expect(fitLines('Seğmenler Parkı', 20, measure)).toEqual(['Seğmenler Parkı']);
    expect(fitLines('Ahmet Taner Kışlalı Parkı', 14, measure)).toEqual(['Ahmet Taner', 'Kışlalı Parkı']);
    expect(fitLines('Cumhuriyetin Ellinci Yılı Büyük Parkı', 14, measure)[1]).toMatch(/…$/);
  });
});
