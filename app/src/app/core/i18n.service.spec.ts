import { TestBed } from '@angular/core/testing';
import { I18nService, detectLang } from './i18n.service';

describe('language detection', () => {
  it('picks the first supported device language', () => {
    expect(detectLang(['de-AT', 'en'])).toBe('de');
    expect(detectLang(['pt-BR', 'tr-TR'])).toBe('tr');
  });
  it('maps every Chinese variant to Simplified', () => {
    expect(detectLang(['zh-TW'])).toBe('zh-Hans');
    expect(detectLang(['zh-Hans-CN'])).toBe('zh-Hans');
  });
  it('falls back to English when no language matches', () => {
    expect(detectLang(['pt-BR', 'ja'])).toBe('en');
    expect(detectLang([])).toBe('en');
  });
});

describe('I18nService', () => {
  let i18n: I18nService;
  beforeEach(() => {
    TestBed.configureTestingModule({});
    i18n = TestBed.inject(I18nService);
  });
  it('switches to right-to-left for Arabic', () => {
    i18n.setLang('ar');
    expect(i18n.dir()).toBe('rtl');
    i18n.setLang('tr');
    expect(i18n.dir()).toBe('ltr');
  });
  it('interpolates parameters', () => {
    i18n.setLang('tr');
    expect(i18n.t('home.sunAway', { min: 18 })).toBe('Güneş 18 dk uzakta');
  });
  it('falls back to English for a missing key', () => {
    i18n.setLang('de');
    expect(i18n.t('_test.onlyEnglish')).toBe('only in English');
  });
});

describe('number ranges in right-to-left text', () => {
  it('isolates a range so it reads low–high in every direction', () => {
    TestBed.configureTestingModule({});
    const i18n = TestBed.inject(I18nService);
    i18n.setLang('tr');
    expect(i18n.range(12, 18)).toBe('⁦12–18⁩');
    expect(i18n.t('home.travel', { range: i18n.range(12, 18) })).toBe('⁦12–18⁩ dk');
  });
});
