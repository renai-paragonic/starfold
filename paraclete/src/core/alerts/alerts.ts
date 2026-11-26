import type { Db } from '../../db/index.js';
import { getAlert } from '../../db/alerts.js';
import type { BotEvent } from '../events/handlers.js';

// What an overlay plays: file names in the media folder, volume 0-100, and
// how long to show an image that has no sound to time it.
export type Alert = { image: string | null; sound: string | null; volume: number; durationMs: number };

// Fans alerts out to every connected overlay.
export function createAlertHub() {
  const listeners = new Set<(alert: Alert) => void>();
  return {
    subscribe(listener: (alert: Alert) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    // Returns how many overlays it reached.
    broadcast(alert: Alert): number {
      for (const listener of listeners) listener(alert);
      return listeners.size;
    },
  };
}

export type AlertHub = ReturnType<typeof createAlertHub>;

export type AlertDeps = { hub: AlertHub; mediaExists: (name: string) => boolean };

const IMAGE = /\.(gif|png|webp|apng)$/i;
const SOUND = /\.(mp3|ogg|wav)$/i;
// A bare file name: no folders, no leading dot, so it can't leave the media folder.
const BARE_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;

export function mediaKind(name: string): 'image' | 'sound' | null {
  if (!BARE_NAME.test(name)) return null;
  if (IMAGE.test(name)) return 'image';
  if (SOUND.test(name)) return 'sound';
  return null;
}

export const MEDIA_TYPES: Record<string, string> = {
  gif: 'image/gif',
  png: 'image/png',
  webp: 'image/webp',
  apng: 'image/apng',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
};

// Redeems with a configured alert play it on the overlays. This runs alongside
// the chat message from the event handler; the two are independent.
export function createAlertHandler(deps: { db: Db; hub: AlertHub }) {
  return (event: BotEvent): void => {
    if (event.type !== 'redeem') return;
    const alert = getAlert(deps.db, event.reward);
    if (alert) deps.hub.broadcast(alert);
  };
}
