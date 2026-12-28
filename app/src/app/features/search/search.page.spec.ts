import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { PhotonService, type Place } from '../../core/photon.service';
import { SearchPage } from './search.page';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('SearchPage', () => {
  it('says "nothing found" only once the search for the last letters has come back empty', async () => {
    const asked: { q: string; answer: (p: Place[]) => void }[] = [];
    const photon = { search: (q: string, _l: string, signal: AbortSignal) => new Promise<Place[]>((ok, no) => {
      asked.push({ q, answer: ok }); signal.addEventListener('abort', () => no(new DOMException('', 'AbortError')));
    }) };
    TestBed.configureTestingModule({ imports: [SearchPage], providers: [provideRouter([]), { provide: PhotonService, useValue: photon }] });
    const page = TestBed.createComponent(SearchPage), none = TestBed.inject(I18nService).t('search.none');
    const says = async () => { await page.whenStable(); page.detectChanges(); return (page.nativeElement as HTMLElement).textContent!.includes(none); };
    const type = (v: string) => { const i = page.nativeElement.querySelector('input'); i.value = v; i.dispatchEvent(new Event('input')); };
    page.detectChanges();

    type('Gök'); expect(await says()).toBe(false); // still waiting for the next letter
    await wait(300); expect(asked.length).toBe(1);
    type('Göks'); asked[0].answer([]); await wait(0); expect(await says()).toBe(false); // too late, and about fewer letters
    await wait(300); expect(asked.length).toBe(2);
    expect(await says()).toBe(false); // the first search was dropped, the second is on its way
    asked[1].answer([]); await wait(0);
    expect(await says()).toBe(true);
  });
});
