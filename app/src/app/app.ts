import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, PLATFORM_ID } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { I18nService } from './core/i18n.service';
import { CountService } from './core/count.service';
import { NotifyService } from './core/notify.service';
import { ThemeService } from './core/theme.service';
import { ShareHandler } from './features/share/share-handler';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<div class="sky" aria-hidden="true"></div><router-outlet /><div class="lid" aria-hidden="true"><div class="sky"></div></div>',
})
export class App {
  // instantiating the service applies <html lang/dir> for the chosen language
  protected readonly i18n = inject(I18nService);

  constructor() {
    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      inject(ShareHandler).install();
      inject(NotifyService).install();
      inject(CountService).install();
      inject(ThemeService).install();
    }
  }
}
