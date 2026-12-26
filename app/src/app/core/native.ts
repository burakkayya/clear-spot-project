import { Capacitor, registerPlugin } from '@capacitor/core';

/** The Android side of ClearSpot (ClearSpotPlugin.java): what no stock plugin offers. */
export interface ClearSpotNative {
  /** System share sheet with a picture (JPEG, base64) and text. */
  shareMeeting(o: { text: string; picture: string }): Promise<void>;
  /** Ask the launcher to put the widget on the home screen; `asked` is false where launchers cannot. */
  pinWidget(): Promise<{ asked: boolean }>;
  /** Keep the background check's state; with `run`, also check now (outside the app's screen) and redraw the widget. */
  check(o: { label: string; key: string; state: string; src: string; event: string; run: boolean }): Promise<void>;
}
export const native = registerPlugin<ClearSpotNative>('ClearSpot');
export const onAndroid = () => Capacitor.getPlatform() === 'android';
