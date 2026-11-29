import { ALERT_EVENTS, type Alert, type AlertEventType } from '../core/alerts/alerts.js';
import type { Db } from './index.js';

export type RewardAlert = Alert & { rewardTitle: string };

type Row = { reward_title: string; image: string | null; sound: string | null; volume: number; duration_ms: number };

const toAlert = (r: Row): RewardAlert => ({
  rewardTitle: r.reward_title,
  image: r.image,
  sound: r.sound,
  volume: r.volume,
  durationMs: r.duration_ms,
});

// Reward titles match case-insensitively (COLLATE NOCASE).
export function getAlert(db: Db, rewardTitle: string): RewardAlert | undefined {
  const row = db.prepare('SELECT * FROM reward_alerts WHERE reward_title = ?').get(rewardTitle) as Row | undefined;
  return row && toAlert(row);
}

export function listAlerts(db: Db): RewardAlert[] {
  return (db.prepare('SELECT * FROM reward_alerts ORDER BY reward_title').all() as Row[]).map(toAlert);
}

// Insert or replace; returns true when it replaced an existing alert.
export function setAlert(db: Db, a: RewardAlert): boolean {
  const existed = getAlert(db, a.rewardTitle) !== undefined;
  db.prepare(
    `INSERT INTO reward_alerts (reward_title, image, sound, volume, duration_ms) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (reward_title) DO UPDATE SET
       reward_title = excluded.reward_title, image = excluded.image, sound = excluded.sound,
       volume = excluded.volume, duration_ms = excluded.duration_ms`,
  ).run(a.rewardTitle, a.image, a.sound, a.volume, a.durationMs);
  return existed;
}

export function deleteAlert(db: Db, rewardTitle: string): boolean {
  return db.prepare('DELETE FROM reward_alerts WHERE reward_title = ?').run(rewardTitle).changes > 0;
}

export type EventAlert = Alert & { eventType: AlertEventType };

type EventRow = Omit<Row, 'reward_title'> & { event_type: AlertEventType };

const toEventAlert = (r: EventRow): EventAlert => ({
  eventType: r.event_type,
  image: r.image,
  sound: r.sound,
  volume: r.volume,
  durationMs: r.duration_ms,
});

export function getEventAlert(db: Db, eventType: AlertEventType): EventAlert | undefined {
  const row = db.prepare('SELECT * FROM event_alerts WHERE event_type = ?').get(eventType) as EventRow | undefined;
  return row && toEventAlert(row);
}

export function listEventAlerts(db: Db): EventAlert[] {
  const rows = db.prepare('SELECT * FROM event_alerts').all() as EventRow[];
  return rows.map(toEventAlert).sort((a, b) => ALERT_EVENTS.indexOf(a.eventType) - ALERT_EVENTS.indexOf(b.eventType));
}

// Insert or replace; returns true when it replaced an existing alert.
export function setEventAlert(db: Db, a: EventAlert): boolean {
  const existed = getEventAlert(db, a.eventType) !== undefined;
  db.prepare(
    `INSERT INTO event_alerts (event_type, image, sound, volume, duration_ms) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (event_type) DO UPDATE SET
       image = excluded.image, sound = excluded.sound, volume = excluded.volume, duration_ms = excluded.duration_ms`,
  ).run(a.eventType, a.image, a.sound, a.volume, a.durationMs);
  return existed;
}

export function deleteEventAlert(db: Db, eventType: AlertEventType): boolean {
  return db.prepare('DELETE FROM event_alerts WHERE event_type = ?').run(eventType).changes > 0;
}
