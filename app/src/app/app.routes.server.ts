import { RenderMode, ServerRoute } from '@angular/ssr';
import { LANGS } from './core/i18n.service';
import { CITIES } from './site/cities';

const langs = [...LANGS];
const each = (pick: (c: (typeof CITIES)[number]) => boolean) => async () =>
  langs.flatMap((lang) => CITIES.filter(pick).map((c) => ({ lang, city: c.slug })));

/** Site pages are prerendered (one static file each, rebuilt daily); app screens render in the browser. */
export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  ...['place/:id', 'legal/:doc', 'point', 'search', 'saved', 'settings', 'sources'].map((path): ServerRoute => ({ path, renderMode: RenderMode.Client })),
  { path: ':lang', renderMode: RenderMode.Prerender, getPrerenderParams: async () => langs.map((lang) => ({ lang })) },
  { path: ':lang/iklim/:city', renderMode: RenderMode.Prerender, getPrerenderParams: each(() => true) },
  { path: ':lang/:city/koylar', renderMode: RenderMode.Prerender, getPrerenderParams: each((c) => c.coastal) },
  { path: ':lang/:city', renderMode: RenderMode.Prerender, getPrerenderParams: each(() => true) },
  { path: '**', renderMode: RenderMode.Client },
];
