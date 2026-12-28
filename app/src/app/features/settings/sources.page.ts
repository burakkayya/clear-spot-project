import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataService } from '../../core/data.service';
import { I18nService } from '../../core/i18n.service';
import { IconComponent } from '../../shared/icon.component';

const FALLBACK = [
  'Contains modified EUMETSAT Meteosat data 2027', 'ECMWF open data, CC BY 4.0', 'Generated using E.U. Copernicus Marine Service Information',
  'Copernicus DEM © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA',
  'SARAH-3 sunlight: EUMETSAT CM SAF, doi:10.5676/EUM_SAF_CM/SARAH/V003', 'Contains modified Copernicus Sentinel data', 'EMODnet Bathymetry Consortium', 'Contains modified Copernicus Climate Change Service information (ERA5)',
  'Night lights: Earth Observation Group VNL V2 (Elvidge et al. 2021), OpenGeoHub, CC BY 4.0', '© OpenStreetMap contributors',
];

@Component({
  selector: 'cs-sources',
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page"><div class="inner">
      <div class="page-head"><a class="back" routerLink="/settings" [attr.aria-label]="i18n.t('nav.back')"><cs-icon name="back" /></a><h1>{{ i18n.t('footer.sources') }}</h1></div>
      <section class="card prose">
        <p>{{ i18n.t('sources.intro') }}</p>
        <ul>@for (a of lines(); track a) { <li>{{ a }}</li> }</ul>
        <p class="muted">{{ i18n.t('sources.osm') }} <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">openstreetmap.org/copyright</a></p>
      </section>
    </div></main>
  `,
})
export class SourcesPage implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly data = inject(DataService);
  protected readonly lines = signal<string[]>(FALLBACK);
  async ngOnInit(): Promise<void> {
    try { const idx = await this.data.index(); if (idx.attribution?.length) this.lines.set(idx.attribution); } catch { /* keep fallback */ }
  }
}
