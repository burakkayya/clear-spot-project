import { eclipse2027 } from '../src/eclipse';
import { showerNight, skyEvents } from '../src/events';

const ANKARA = [39.93, 32.85] as const, BODRUM = [37.03, 27.43] as const;
const local = (d: Date) => new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 16);

test('the Quadrantids of 2027 peak before dawn on 4 January under a dark sky', () => {
  const s = showerNight('quadrantids', new Date('2026-12-26T09:00:00Z'), ...ANKARA)!;
  expect(local(s.peak).slice(0, 10)).toBe('2027-01-04');
  expect(local(s.from) >= '2027-01-04T01:00' && local(s.to) <= '2027-01-04T07:30').toBe(true);
  expect(s.perHour).toBeGreaterThanOrEqual(30);
  expect(s.perHour).toBeLessThanOrEqual(80);
  expect(s.moonLit).toBeLessThan(0.2);
});

test('the Perseids of 2027 are best late in the night of 12 to 13 August, after the moon has set', () => {
  const s = showerNight('perseids', new Date('2027-06-01T09:00:00Z'), ...ANKARA)!;
  expect(local(s.peak).slice(0, 10)).toBe('2027-08-13');
  expect(local(s.peak) >= '2027-08-13T02:00' && local(s.peak) <= '2027-08-13T05:00').toBe(true);
});

test('full moon spoils the Geminids of 2027', () => {
  const s = showerNight('geminids', new Date('2027-09-01T09:00:00Z'), ...ANKARA)!;
  expect(['2027-12-14', '2027-12-15']).toContain(local(s.peak).slice(0, 10));
  expect(s.moonLit).toBeGreaterThan(0.9);
  expect(s.perHour).toBeLessThan(40);
});

test('the partial solar eclipse of 2 August 2027 matches published figures', () => {
  // tutiempo.net: Karabük 61.3 % of the diameter at 12:44:41, Murgul 48.7 %
  const e = eclipse2027(41.2, 32.627)!;
  expect(e.magnitude).toBeCloseTo(0.613, 2);
  expect(Math.abs(e.peak.getTime() - Date.parse('2027-08-02T09:44:41Z'))).toBeLessThan(30_000);
  expect(eclipse2027(41.28, 41.55)!.magnitude).toBeCloseTo(0.487, 2);
  expect(e.covered).toBeGreaterThan(0.5); // of the disc, less than of the diameter
  expect(e.covered).toBeLessThan(e.magnitude);
  expect(e.from < e.peak && e.peak < e.to).toBe(true);
  expect(eclipse2027(...BODRUM)!.covered).toBeGreaterThan(eclipse2027(...ANKARA)!.covered); // closer to the path of totality
  expect(eclipse2027(-40, -100)).toBeNull(); // the other side of the world
});

test('total on the central line near Luxor', () => {
  expect(eclipse2027(25.5, 33.2)!.magnitude).toBeGreaterThan(1);
});

test('the calendar is sorted, starts now and knows the moonless weekends', () => {
  const now = new Date('2026-12-26T09:00:00Z');
  const list = skyEvents(now, ...ANKARA);
  expect(list.map((e) => e.from.getTime())).toEqual([...list.map((e) => e.from.getTime())].sort((a, b) => a - b));
  expect(list.every((e) => e.to > now)).toBe(true);
  expect(list.filter((e) => e.kind === 'shower').map((e) => e.id)).toEqual(['quadrantids-2027', 'perseids-2027', 'geminids-2027']);
  expect(list.find((e) => e.kind === 'eclipse')?.id).toBe('eclipse-2027-08-02');
  const moonless = list.filter((e) => e.kind === 'moonless');
  expect(moonless.length).toBeGreaterThanOrEqual(10); // about one a month
  expect(moonless.length).toBeLessThanOrEqual(16);
  expect(moonless.every((e) => [5, 6].includes(new Date(e.from.getTime() + 3 * 3_600_000).getUTCDay()))).toBe(true);
  // new moon on 7 January 2027: the weekend of 8–9 January
  expect(['2027-01-08', '2027-01-09']).toContain(local(moonless[0].from).slice(0, 10));
});
