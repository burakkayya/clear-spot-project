import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { computed, effect, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import ar from '../../i18n/ar.json';
import de from '../../i18n/de.json';
import en from '../../i18n/en.json';
import es from '../../i18n/es.json';
import fr from '../../i18n/fr.json';
import it from '../../i18n/it.json';
import ru from '../../i18n/ru.json';
import tr from '../../i18n/tr.json';
import zhHans from '../../i18n/zh-Hans.json';

export const LANGS = ['en', 'tr', 'ru', 'de', 'ar', 'fr', 'es', 'it', 'zh-Hans'] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_NAMES: Record<Lang, string> = {
  en: 'English', tr: 'Türkçe', ru: 'Русский', de: 'Deutsch', ar: 'العربية', fr: 'Français', es: 'Español', it: 'Italiano', 'zh-Hans': '简体中文',
};
const DICTS: Record<Lang, Record<string, string>> = { en, tr, ru, de, ar, fr, es, it, 'zh-Hans': zhHans };
const STORAGE_KEY = 'cs.lang';

/** First device language whose primary subtag we support (any zh → zh-Hans), else English. */
export function detectLang(languages: readonly string[]): Lang {
  for (const l of languages) {
    const primary = l.toLowerCase().split('-')[0];
    if (primary === 'zh') return 'zh-Hans';
    if ((LANGS as readonly string[]).includes(primary)) return primary as Lang;
  }
  return 'en';
}

@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly doc = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly lang = signal<Lang>(this.initial());
  readonly dir = computed(() => (this.lang() === 'ar' ? 'rtl' : 'ltr'));
  readonly locale = computed(() => (this.lang() === 'zh-Hans' ? 'zh-Hans-CN' : this.lang()));
  private readonly plural = computed(() => new Intl.PluralRules(this.locale()));

  constructor() {
    effect(() => {
      const el = this.doc.documentElement;
      el.setAttribute('lang', this.lang());
      el.setAttribute('dir', this.dir());
    });
  }

  private initial(): Lang {
    if (!this.browser) return 'tr';
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as Lang | null;
      if (saved && (LANGS as readonly string[]).includes(saved)) return saved;
    } catch { /* storage unavailable */ }
    return detectLang(navigator.languages ?? [navigator.language]);
  }

  setLang(l: Lang, persist = true): void {
    this.lang.set(l);
    if (persist && this.browser) try { localStorage.setItem(STORAGE_KEY, l); } catch { /* ignore */ }
  }

  /** Translate `key`; `{name}` placeholders are replaced; `count` selects `key.one`/`key.other` when present. */
  t(key: string, params: Record<string, string | number> = {}): string {
    const dict = DICTS[this.lang()];
    let k = key;
    if (typeof params['count'] === 'number') {
      const form = `${key}.${this.plural().select(params['count'] as number)}`;
      if (dict[form] ?? DICTS.en[form]) k = form;
    }
    const raw = dict[k] ?? DICTS.en[k] ?? key;
    return raw.replace(/\{(\w+)\}/g, (_, p) => (p in params ? this.num(params[p]) : `{${p}}`));
  }

  /** Raw templates of the current language and of English (the background runner fills them itself). */
  dicts(): { dict: Record<string, string>; en: Record<string, string> } {
    return { dict: DICTS[this.lang()], en: DICTS.en };
  }

  /** "12–18" wrapped in LRI…PDI so it never flips inside right-to-left text. */
  range(a: number | string, b: number | string): string {
    return `⁦${this.num(a)}–${this.num(b)}⁩`;
  }

  num(v: string | number): string {
    return typeof v === 'number' ? new Intl.NumberFormat(this.locale()).format(v) : v;
  }
}
