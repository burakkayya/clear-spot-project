import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { istanbulDate } from '../../core/istanbul';
import { SavedStore, type SavedPlace } from '../../core/saved.store';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'cs-saved',
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page"><div class="inner">
      <div class="page-head"><a class="back" routerLink="/" [attr.aria-label]="i18n.t('nav.back')"><cs-icon name="back" /></a><h1>{{ i18n.t('saved.title') }}</h1></div>
      @if (store.places().length) {
        <section class="card">
          <ul class="rows">
            @for (p of store.places(); track p.id) {
              <li class="item">
                <a [routerLink]="link(p)" [queryParams]="query(p)"><cs-icon name="pin" />{{ p.name }}</a>
                <button type="button" class="btn" (click)="store.remove(p.id)" [attr.aria-label]="i18n.t('saved.remove', { name: p.name })"><cs-icon name="close" [size]="16" /></button>
              </li>
            }
          </ul>
        </section>
        <section class="card">
          <h2>{{ i18n.t('plan.title') }}</h2>
          <p class="muted">{{ i18n.t('plan.hint') }}</p>
          <div class="plan-form">
            <label class="field">{{ i18n.t('plan.place') }}
              <select #place>@for (p of store.places(); track p.id) { <option [value]="p.id">{{ p.name }}</option> }</select></label>
            <label class="field">{{ i18n.t('plan.date') }}<input #date type="date" [min]="today" [value]="today" /></label>
            <button type="button" class="btn primary" (click)="store.addPlan(place.value, date.value)">{{ i18n.t('plan.add') }}</button>
          </div>
          @if (store.plans().length) {
            <ul class="rows">
              @for (pl of store.plans(); track pl.id) {
                <li class="item"><span>{{ nameOf(pl.placeId) }} · <span class="num">{{ pl.date }}</span></span>
                  <button type="button" class="btn" (click)="store.removePlan(pl.id)" [attr.aria-label]="i18n.t('plan.remove')"><cs-icon name="close" [size]="16" /></button></li>
              }
            </ul>
          }
        </section>
      } @else {
        <section class="card"><h2>{{ i18n.t('saved.emptyTitle') }}</h2><p class="muted">{{ i18n.t('saved.empty') }}</p>
          <a class="btn" routerLink="/search"><cs-icon name="search" [size]="18" />{{ i18n.t('saved.find') }}</a></section>
      }
    </div></main>
  `,
  styles: `
    .item { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-block: 8px; }
    .item a { display: inline-flex; align-items: center; gap: 10px; color: inherit; text-decoration: none; font-weight: 600; min-height: 44px; }
    .item a:hover { text-decoration: underline; text-underline-offset: 3px; }
    .item .btn { min-width: 44px; padding: 0; border-color: var(--cs-line); }
    .plan-form { display: grid; grid-template-columns: 1fr 1fr auto; gap: var(--cs-gap-3); align-items: end; }
    @media (max-width: 520px) { .plan-form { grid-template-columns: 1fr; } }
  `,
})
export class SavedPage implements OnInit {
  protected readonly i18n = inject(I18nService);
  protected readonly store = inject(SavedStore);
  protected readonly today = istanbulDate();
  ngOnInit(): void { void this.store.load(); }
  protected link = (p: SavedPlace) => (p.id.startsWith('osm-') ? ['/place', p.id] : ['/point']);
  protected query = (p: SavedPlace) => (p.id.startsWith('osm-') ? {} : { lat: p.lat, lon: p.lon, name: p.name });
  protected nameOf = (id: string) => this.store.places().find((p) => p.id === id)?.name ?? id;
}
