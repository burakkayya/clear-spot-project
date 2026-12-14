import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { PlaceDataService, type PlaceData } from '../../core/place-data.service';
import { RecoService } from '../../core/reco.service';
import { SavedStore } from '../../core/saved.store';
import { FooterNoteComponent } from '../../shared/footer-note.component';
import { IconComponent } from '../../shared/icon.component';
import { SceneComponent } from '../../scene/scene.component';
import { PlaceViewComponent, type PlaceTarget } from './place-view.component';

/** /place/:id (a ranked spot) and /point?lat&lon&name (any point: search result, pin, shared link). */
@Component({
  selector: 'cs-place',
  imports: [RouterLink, IconComponent, PlaceViewComponent, FooterNoteComponent, SceneComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page"><div class="inner">
      <div class="page-head"><a class="back" routerLink="/" [attr.aria-label]="i18n.t('nav.back')"><cs-icon name="back" /></a></div>
      @if (target(); as t) {
        @if (data(); as d) { <cs-place-view [target]="t" [data]="d"><cs-scene [center]="{ lat: t.lat, lon: t.lon }" /></cs-place-view> }
      } @else if (missing()) {
        <p>{{ i18n.t('place.notFound') }}</p>
      } @else {
        <div class="skeleton" aria-hidden="true"></div>
      }
      <cs-footer-note />
    </div></main>
  `,
  styles: '.skeleton{height:220px;border-radius:14px;background:#efe6d4}',
})
export class PlacePage implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly places = inject(PlaceDataService);
  private readonly reco = inject(RecoService);
  private readonly saved = inject(SavedStore);
  readonly id = input<string>();
  readonly lat = input<string>();
  readonly lon = input<string>();
  readonly name = input<string>();
  protected readonly target = signal<PlaceTarget | null>(null);
  protected readonly data = signal<PlaceData | null>(null);
  protected readonly missing = signal(false);

  async ngOnInit(): Promise<void> {
    void this.saved.load();
    const id = this.id();
    let t: PlaceTarget | null = null;
    if (id) {
      const known = this.reco.spots().find((s) => s.id === id) ?? (await this.places.findSpot(id, this.reco.origin()));
      if (known) t = { id, name: known.name.default, lat: known.lat, lon: known.lon, spot: known };
    } else if (this.lat() && this.lon()) {
      const lat = Number(this.lat()), lon = Number(this.lon());
      t = { id: `pt-${lat.toFixed(4)}_${lon.toFixed(4)}`, name: this.name() || this.i18n.t('place.pinned'), lat, lon, spot: null };
    }
    if (!t) { this.missing.set(true); return; }
    this.target.set(t);
    this.data.set(await this.places.load(t.lat, t.lon, t.spot?.id));
  }
}
