import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { cityMagAt, skyEvents, tileId, type LightTile, lightData } from '@clearspot/engine';
import { AnchorStore } from '../../core/anchors.store';
import { DataService } from '../../core/data.service';
import { I18nService } from '../../core/i18n.service';
import { LocationService } from '../../core/location.service';
import { DEFAULT_PLACE } from '../../core/reco.service';
import { eventLines, eventName, eventWhen, type SkyTexts } from '../../core/sky-events';
import { FooterNoteComponent } from '../../shared/footer-note.component';
import { IconComponent } from '../../shared/icon.component';
import { SkyGlyphComponent } from './sky-glyph.component';

/** The year above you: showers, moonless weekends, the eclipse of 2027. */
@Component({
  selector: 'cs-sky',
  imports: [RouterLink, IconComponent, SkyGlyphComponent, FooterNoteComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page"><div class="inner">
      <div class="page-head"><a class="back" routerLink="/" [attr.aria-label]="i18n.t('nav.back')"><cs-icon name="back" /></a><h1>{{ i18n.t('sky.title') }}</h1></div>
      <ol class="rows" data-testid="sky-events">
        @for (e of events(); track e.id) {
          <li [class]="e.kind"><cs-sky-glyph [event]="e.event" />
            <div><h2>{{ e.name }}</h2><p class="when num">{{ e.when }}</p>@for (l of e.lines; track l) { <p class="muted">{{ l }}</p> }</div></li>
        }
      </ol>
      <cs-footer-note />
    </div></main>
  `,
  styles: `
    li { display: grid; grid-template-columns: 52px minmax(0, 1fr); gap: 18px; padding-block: 20px; }
    li > div { display: grid; gap: 4px; }
    h2 { font-size: var(--cs-t-lg); font-weight: 600; letter-spacing: -0.015em; line-height: 1.25; }
    .when { font-weight: 600; font-size: var(--cs-t-sm); }
    /* moonless weekends come every month: quieter than what happens once a year */
    .moonless h2 { font-weight: 400; }
  `,
})
export class SkyPage implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly anchors = inject(AnchorStore);
  private readonly location = inject(LocationService);
  private readonly data = inject(DataService);
  private readonly place = signal<{ lat: number; lon: number } | null>(null);
  private readonly mag = signal<number | undefined>(undefined);
  protected readonly events = computed(() => {
    const p = this.place();
    if (!p) return [];
    const tx: SkyTexts = { locale: this.i18n.locale(), t: (k, v) => this.i18n.t(k, v), range: (a, b) => this.i18n.range(a, b) };
    return skyEvents(new Date(), p.lat, p.lon, { cityMag: this.mag() }).map((e) => ({ id: e.id, kind: e.kind, event: e, name: tx.t(eventName(e)), when: eventWhen(e, tx), lines: eventLines(e, tx) }));
  });

  async ngOnInit(): Promise<void> {
    await this.anchors.load();
    const p = this.location.current() ?? this.anchors.list()[0] ?? DEFAULT_PLACE;
    this.place.set(p);
    const light = await this.data.light(tileId(p.lat, p.lon)).catch((): LightTile | null => null);
    const mag = light ? cityMagAt(lightData([light]), p.lat, p.lon) : null;
    if (mag !== null && !Number.isNaN(mag)) this.mag.set(mag);
  }
}
