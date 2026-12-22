import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { LANGS } from '../core/i18n.service';
import { siteUrl } from './site-data.service';

@Injectable({ providedIn: 'root' })
export class Seo {
  private readonly doc = inject(DOCUMENT);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);

  set(t: string, description: string, pathAfterLang: string, lang: string): void {
    this.title.setTitle(t);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:title', content: t });
    this.meta.updateTag({ property: 'og:description', content: description });
    const head = this.doc.head;
    head.querySelectorAll('link[rel="canonical"], link[rel="alternate"][hreflang]').forEach((l) => l.remove());
    const base = siteUrl();
    const add = (attrs: Record<string, string>) => {
      const l = this.doc.createElement('link');
      Object.entries(attrs).forEach(([k, v]) => l.setAttribute(k, v));
      head.appendChild(l);
    };
    add({ rel: 'canonical', href: `${base}/${lang}${pathAfterLang}` });
    for (const l of LANGS) add({ rel: 'alternate', hreflang: l, href: `${base}/${l}${pathAfterLang}` });
    add({ rel: 'alternate', hreflang: 'x-default', href: `${base}/en${pathAfterLang}` });
  }
}
