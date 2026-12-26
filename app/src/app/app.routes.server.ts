import { RenderMode, ServerRoute } from '@angular/ssr';
import { LANGS } from './core/i18n.service';
import type { IndexFile } from '@clearspot/engine';
import { citiesWithData, coveCitiesWithData, type City } from './site/cities';
import { readSiteFile } from './site/server-reader';

const langs = [...LANGS];
/** Pages exist only for cities whose tile has data in the published index (CLEARSPOT_DATA_DIR). */
const index = () => readSiteFile('v1/index.json').then((v) => v as IndexFile, () => null);
const each = (pick: (i: IndexFile | null) => City[]) => async () => {
  const cities = pick(await index());
  return langs.flatMap((lang) => cities.map((c) => ({ lang, city: c.slug })));
};

/** Site pages are prerendered (one static file each, rebuilt daily); app screens render in the browser. */
export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  ...['place/:id', 'legal/:doc', 'point', 'search', 'saved', 'sky', 'settings', 'sources'].map((path): ServerRoute => ({ path, renderMode: RenderMode.Client })),
  { path: ':lang', renderMode: RenderMode.Prerender, getPrerenderParams: async () => langs.map((lang) => ({ lang })) },
  { path: ':lang/iklim/:city', renderMode: RenderMode.Prerender, getPrerenderParams: each(citiesWithData) },
  { path: ':lang/:city/koylar', renderMode: RenderMode.Prerender, getPrerenderParams: each(coveCitiesWithData) },
  { path: ':lang/:city', renderMode: RenderMode.Prerender, getPrerenderParams: each(citiesWithData) },
  { path: '**', renderMode: RenderMode.Client },
];
