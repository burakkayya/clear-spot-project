import { Capacitor, registerPlugin } from '@capacitor/core';

/** The Android side of ClearSpot (ClearSpotPlugin.java): what no stock plugin offers. */
export interface ClearSpotNative {
  /** System share sheet with a picture (JPEG, base64) and text. */
  shareMeeting(o: { text: string; picture: string }): Promise<void>;
  /** Ask the launcher to put the widget on the home screen; `asked` is false where launchers cannot. */
  pinWidget(): Promise<{ asked: boolean }>;
  /** Draw the widget again with the newest text. */
  refreshWidget(): Promise<void>;
}
export const native = registerPlugin<ClearSpotNative>('ClearSpot');
export const onAndroid = () => Capacitor.getPlatform() === 'android';
