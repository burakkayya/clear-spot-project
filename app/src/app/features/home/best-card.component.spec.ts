import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { seaSummary, type Recommendation, type SpotSea } from '@clearspot/engine';
import { I18nService } from '../../core/i18n.service';
import { BestCardComponent } from './best-card.component';

const arrival = new Date('2026-12-17T10:35:00Z');
function headline(clarity: number): string {
  const sea = { hs: [0], swellH: [0], windSeaH: [0], periodS: [3], dirDeg: [0], cls: ['glassy'], clarity: [clarity], foam: [0] } as unknown as SpotSea;
  const rec = { spot: { id: 'osm-w1', kind: 'beach', name: { default: 'Güneşlenme plajı' }, lat: 39.8, lon: 32.6 }, travelMin: [24, 36], arrival, window: null, prob: 1,
    comfortClass: 'crisp', aboveFog: false, windLocal: 1, windRegime: 'shelter', reach: 'car', reasons: [], sea: seaSummary(sea, [arrival.toISOString()], arrival) } as unknown as Recommendation;
  TestBed.configureTestingModule({ imports: [BestCardComponent], providers: [provideRouter([])] });
  const card = TestBed.createComponent(BestCardComponent);
  card.componentRef.setInput('rec', rec); card.componentRef.setInput('mode', 'sea'); card.detectChanges();
  return (card.nativeElement as HTMLElement).querySelector('h1')!.textContent!.trim();
}

describe('the heading of the sea mode', () => {
  const says = (key: string) => TestBed.inject(I18nService).t(key, { min: 30 });
  it('promises clear water when the line under it does too', () => expect(headline(80)).toBe(says('home.seaAway')));
  it('only names the sea when the water is a little hazy', () => {
    const h = headline(65);
    expect(says('home.seaNear')).not.toBe('home.seaNear');
    expect(h).toBe(says('home.seaNear'));
  });
});
