import type { Db } from '../../db/index.js';
import { getAlert, getEventAlert } from '../../db/alerts.js';
import type { BotEvent, EventType } from '../events/handlers.js';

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

// Events that can have an overlay alert of their own. Redeems use reward_alerts instead.
export type AlertEventType = Exclude<EventType, 'redeem'>;
export const ALERT_EVENTS: readonly AlertEventType[] = ['follow', 'sub', 'resub', 'gift', 'raid'];

// Events with a configured alert play it on the overlays: a redeem by its
// reward title, any other event by its type. This runs alongside the chat
// message from the event handler; the two are independent.
export function createAlertHandler(deps: { db: Db; hub: AlertHub }) {
  return (event: BotEvent): void => {
    const alert = event.type === 'redeem' ? getAlert(deps.db, event.reward) : getEventAlert(deps.db, event.type);
    if (alert) deps.hub.broadcast(alert);
  };
}
