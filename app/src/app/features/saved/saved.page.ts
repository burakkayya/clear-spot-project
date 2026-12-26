import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AnchorStore, type KeptRole } from '../../core/anchors.store';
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
      <section class="everyday">
        <h2>{{ i18n.t('anchor.title') }}</h2>
        <ul class="rows places" data-testid="anchors">
          @for (r of roles; track r) {
            <li class="item">
              @if (kept(r); as a) {
                <a routerLink="/search" [queryParams]="{ as: r }"><cs-icon [name]="r" /><span class="what">{{ i18n.t('anchor.' + r) }}@if (a.name) { <small>{{ a.name }}</small> }</span></a>
                <button type="button" class="btn" (click)="anchors.remove(r)" [attr.aria-label]="i18n.t('saved.remove', { name: i18n.t('anchor.' + r) })"><cs-icon name="close" [size]="16" /></button>
              } @else {
                <a routerLink="/search" [queryParams]="{ as: r }"><cs-icon name="plus" />{{ i18n.t(r === 'home' ? 'anchor.addHome' : 'anchor.addWork') }}</a>
              }
            </li>
          }
        </ul>
      </section>
      @if (store.places().length) {
        <section>
          <ul class="rows places">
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
        <section class="none"><h2>{{ i18n.t('saved.emptyTitle') }}</h2><p>{{ i18n.t('saved.empty') }}</p>
          <a class="btn primary" routerLink="/search"><cs-icon name="search" [size]="18" />{{ i18n.t('saved.find') }}</a></section>
      }
    </div></main>
  `,
  styles: `
    .item { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-block: 8px; }
    .item a { flex: 1; min-width: 0; display: flex; align-items: center; gap: 14px; text-decoration: none; min-height: 56px; }
    .places a { font-size: var(--cs-t-lg); letter-spacing: -0.02em; }
    .everyday { display: grid; gap: var(--cs-gap-2); } .everyday h2 { font-size: var(--cs-t-lg); font-weight: 400; letter-spacing: -0.02em; }
    .what { display: grid; min-width: 0; } .what small { font-size: var(--cs-t-sm); color: var(--cs-ink-2); letter-spacing: 0; }
    .none { display: grid; gap: var(--cs-gap-4); justify-items: start; font-size: var(--cs-t-lg); line-height: 1.45; } .none .btn { font-size: var(--cs-t-md); }
    .item a:hover { text-decoration: underline; text-underline-offset: 3px; }
    .item .btn { min-width: 48px; min-height: 48px; padding: 0; }
    .plan-form { display: grid; grid-template-columns: 1fr 1fr auto; gap: var(--cs-gap-3); align-items: end; }
    @media (max-width: 520px) { .plan-form { grid-template-columns: 1fr; } }
  `,
})
export class SavedPage implements OnInit {
  protected readonly i18n = inject(I18nService);
  protected readonly store = inject(SavedStore);
  protected readonly anchors = inject(AnchorStore);
  protected readonly roles: KeptRole[] = ['home', 'work'];
  protected readonly kept = (r: KeptRole) => this.anchors.list().find((a) => a.role === r);
  protected readonly today = istanbulDate();
  ngOnInit(): void { void this.store.load(); void this.anchors.load(); }
  protected link = (p: SavedPlace) => (p.id.startsWith('osm-') ? ['/place', p.id] : ['/point']);
  protected query = (p: SavedPlace) => (p.id.startsWith('osm-') ? {} : { lat: p.lat, lon: p.lon, name: p.name });
  protected nameOf = (id: string) => this.store.places().find((p) => p.id === id)?.name ?? id;
}
