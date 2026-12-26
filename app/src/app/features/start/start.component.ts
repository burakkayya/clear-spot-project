import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AnchorStore } from '../../core/anchors.store';
import { I18nService } from '../../core/i18n.service';
import { RecoService } from '../../core/reco.service';
import { IconComponent } from '../../shared/icon.component';

/** The first ten seconds: one question, before the phone asks for anything. */
@Component({
  selector: 'cs-start',
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>{{ i18n.t('start.q') }}</h1>
    <p>{{ i18n.t('start.hint') }}</p>
    <a class="find" routerLink="/search" [queryParams]="{ as: 'home' }"><cs-icon name="search" />{{ i18n.t('start.search') }}</a>
    <div class="more">
      <button type="button" class="btn" [disabled]="busy()" (click)="mine()"><cs-icon name="locate" [size]="18" />{{ i18n.t('nav.locate') }}</button>
      <button type="button" class="skip" (click)="skip()">{{ i18n.t('start.skip') }}</button>
    </div>
  `,
  styles: `
    :host { display: grid; gap: var(--cs-gap-4); padding-block-start: var(--cs-gap-2); }
    h1 { font-size: var(--cs-t-2xl); }
    p { max-width: 42ch; }
    .find { display: flex; align-items: center; gap: 12px; min-height: 60px; padding-inline: 22px; margin-block-start: var(--cs-gap-2); border-radius: var(--cs-r-pill); background: var(--cs-pill); color: var(--cs-on-pill); font-weight: 600; text-decoration: none; transition: background-color 160ms, transform 200ms var(--cs-ease); }
    .find:hover { background: var(--cs-pill-2); } .find:active { transform: scale(0.98); }
    .more { display: flex; flex-wrap: wrap; align-items: center; gap: var(--cs-gap-2); }
    .skip { min-height: 52px; padding-inline: 16px; border: 0; background: none; font-weight: 600; cursor: pointer; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 5px; }
  `,
})
export class StartComponent {
  protected readonly i18n = inject(I18nService);
  private readonly anchors = inject(AnchorStore);
  private readonly reco = inject(RecoService);
  protected readonly busy = signal(false);

  protected async mine(): Promise<void> {
    this.busy.set(true);
    const at = await this.reco.locate();
    if (at) await this.anchors.set('home', { name: '', ...at });
    else await this.skip(); // the phone said no: go on from Ankara, search stays open
    this.busy.set(false);
  }
  protected async skip(): Promise<void> {
    await this.anchors.start();
    await this.reco.start();
  }
}
