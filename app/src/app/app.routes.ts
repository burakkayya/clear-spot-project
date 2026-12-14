import { Routes } from '@angular/router';
import { HomePage } from './features/home/home.page';

export const routes: Routes = [
  { path: '', component: HomePage },
  { path: 'place/:id', loadComponent: () => import('./features/place/place.page').then((m) => m.PlacePage) },
  { path: 'point', loadComponent: () => import('./features/place/place.page').then((m) => m.PlacePage) },
  { path: 'search', loadComponent: () => import('./features/search/search.page').then((m) => m.SearchPage) },
  { path: 'saved', loadComponent: () => import('./features/saved/saved.page').then((m) => m.SavedPage) },
  { path: 'settings', loadComponent: () => import('./features/settings/settings.page').then((m) => m.SettingsPage) },
  { path: 'sources', loadComponent: () => import('./features/settings/sources.page').then((m) => m.SourcesPage) },
  { path: 'legal/:doc', loadComponent: () => import('./features/settings/legal.page').then((m) => m.LegalPage) },
  { path: '**', redirectTo: '' },
];
