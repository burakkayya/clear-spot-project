import { Routes, UrlSegment } from '@angular/router';
import { HomePage } from './features/home/home.page';
import { LANGS } from './core/i18n.service';

/** Site pages only match when the first segment is one of our languages. */
const langFirst = (_route: unknown, segs: UrlSegment[]) => !!segs[0] && (LANGS as readonly string[]).includes(segs[0].path);

export const routes: Routes = [
  { path: '', component: HomePage },
  { path: 'place/:id', loadComponent: () => import('./features/place/place.page').then((m) => m.PlacePage) },
  { path: 'point', loadComponent: () => import('./features/place/place.page').then((m) => m.PlacePage) },
  { path: 'search', loadComponent: () => import('./features/search/search.page').then((m) => m.SearchPage) },
  { path: 'saved', loadComponent: () => import('./features/saved/saved.page').then((m) => m.SavedPage) },
  { path: 'sky', loadComponent: () => import('./features/sky/sky.page').then((m) => m.SkyPage) },
  { path: 'settings', loadComponent: () => import('./features/settings/settings.page').then((m) => m.SettingsPage) },
  { path: 'sources', loadComponent: () => import('./features/settings/sources.page').then((m) => m.SourcesPage) },
  { path: 'legal/:doc', loadComponent: () => import('./features/settings/legal.page').then((m) => m.LegalPage) },
  { path: ':lang', canMatch: [langFirst], loadComponent: () => import('./site/landing.page').then((m) => m.LandingPage) },
  { path: ':lang/iklim/:city', canMatch: [langFirst], loadComponent: () => import('./site/climate.page').then((m) => m.ClimatePage) },
  { path: ':lang/:city/koylar', canMatch: [langFirst], data: { mode: 'coves' }, loadComponent: () => import('./site/city.page').then((m) => m.CityPage) },
  { path: ':lang/:city', canMatch: [langFirst], loadComponent: () => import('./site/city.page').then((m) => m.CityPage) },
  { path: '**', redirectTo: '' },
];
