import { inject, Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { formatLocal } from '@clearspot/engine';
import { appConfig } from '../../core/config';
import { I18nService } from '../../core/i18n.service';
import { istanbulStamp } from '../../core/istanbul';
import { native, onAndroid } from '../../core/native';
import type { SceneComponent } from '../../scene/scene.component';
import { meetPicture, SCENE } from './meet-picture';

export interface Meeting { id: string; name: string; lat: number; lon: number; /** A place of ours (else any point). */ spot: boolean; at: Date; when: string; cityMag: number | null; scene?: SceneComponent }

/** Opens on the web without the app, showing the place as it will be at that time. */
export function meetLink(m: Pick<Meeting, 'id' | 'name' | 'lat' | 'lon' | 'spot' | 'at'>, base: string): string {
  const at = `at=${istanbulStamp(m.at)}&meet=1`;
  return m.spot ? `${base}/place/${m.id}?${at}` : `${base}/point?lat=${m.lat.toFixed(5)}&lon=${m.lon.toFixed(5)}&name=${encodeURIComponent(m.name)}&${at}`;
}

/** "Let's meet here": a picture and a link through whatever the phone shares with. */
@Injectable({ providedIn: 'root' })
export class MeetService {
  private readonly i18n = inject(I18nService);

  async invite(m: Meeting): Promise<'shared' | 'copied' | 'closed'> {
    const time = formatLocal(m.at, this.i18n.locale()), day = m.when.endsWith(time) ? m.when.slice(0, -time.length).trim() : '';
    const text = this.i18n.t('share.text', { place: m.name, time: m.when }), url = meetLink(m, appConfig().siteUrl), full = `${text}\n${url}`;
    const picture = await meetPicture({ place: m.name, day: day || null, time, at: m.at, lat: m.lat, lon: m.lon, cityMag: m.cityMag, rtl: this.i18n.dir() === 'rtl',
      scene: m.scene?.picture(SCENE.width, SCENE.height, m.at) ?? null }).catch(() => null);
    try {
      if (onAndroid() && picture) { await native.shareMeeting({ text: full, picture: await base64(picture) }); return 'shared'; }
      const files = picture ? [new File([picture], 'clearspot.jpg', { type: 'image/jpeg' })] : [];
      if (files.length && navigator.canShare?.({ files })) { await navigator.share({ files, text: full }); return 'shared'; }
      if (Capacitor.isNativePlatform()) { const { Share } = await import('@capacitor/share'); await Share.share({ text, url }); return 'shared'; }
      if (navigator.share) { await navigator.share({ text, url }); return 'shared'; }
    } catch (e) {
      if ((e as Error).name === 'AbortError' || /cancel/i.test((e as Error).message ?? '')) return 'closed';
    }
    await navigator.clipboard.writeText(full);
    return 'copied';
  }
}

async function base64(b: Blob): Promise<string> {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let k = 0; k < bytes.length; k += 0x8000) s += String.fromCharCode(...bytes.subarray(k, k + 0x8000));
  return btoa(s);
}
