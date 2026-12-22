import { liveData } from '../src/live';
import { recommend } from '../src/rank';
import { seaSummary } from '../src/sea';
import type { SeaTile, SpotsTile } from '../src/schema';
import { fixture } from './helpers';
import { makeLive } from './make';

const sea = fixture<SeaTile>('sea.t36_27.json');
const spots = fixture<SpotsTile>('spots.t36_27.json').spots;
const NOW = '2026-12-14T09:00:00Z';
const live = liveData([makeLive('t36_27', NOW, () => 90)]);
const user = { lat: 36.7, lon: 27.6 };

test('rough coves are never recommended', () => {
  const recs = recommend({ mode: 'sea', user, now: new Date(NOW), spots, live, sea: [sea] });
  expect(recs.map((r) => r.spot.id)).not.toContain('osm-w2002');
  expect(recs.length).toBe(2);
});

test('boat and car coves are treated equally', () => {
  const base = spots[0];
  const car = { ...base, id: 'osm-w9001', access: 'car' as const };
  const boat = { ...base, id: 'osm-w9002', access: 'boat' as const };
  const s = { ...sea, spots: { ...sea.spots, 'osm-w9001': sea.spots['osm-w2001'], 'osm-w9002': sea.spots['osm-w2001'] } };
  const recs = recommend({ mode: 'sea', user, now: new Date(NOW), spots: [car, boat], live, sea: [s] });
  expect(recs[0].score).toBeCloseTo(recs[1].score, 9);
});

test('sea summary line keys', () => {
  const sum = seaSummary(sea.spots['osm-w2001'], sea.hours, new Date(NOW));
  expect(sum.cls).toBe('glassy');
  expect(sum.lineKeys).toEqual(['sea.clarity.clear', 'sea.wave.glassy', 'sea.foam.none']);
});
