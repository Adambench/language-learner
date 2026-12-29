// Text shared into the app, or picked with "Read in Lughah" in another app's text menu.
// The Android side is SharedTextPlugin.java.
import { Capacitor, registerPlugin } from '@capacitor/core';

const SharedText = registerPlugin<{ take(): Promise<{ text?: string }> }>('SharedText');

export async function takeSharedText(): Promise<string> {
  if (!Capacitor.isNativePlatform()) return '';
  try {
    return (await SharedText.take()).text?.trim() ?? '';
  } catch {
    return '';
  }
}
