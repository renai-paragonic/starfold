import { DatabaseSync } from 'node:sqlite';
import type { Db } from '../db/index.js';
import type { Logger } from '../logger.js';

// Ezra's tables (ezra_*) belong to the Starfold app, which creates them with
// EF Core migrations. The bot only reads them, through a read-only connection,
// and only ever sees public notes.

// Opens Ezra's database read-only, or returns null (with one warning) if the
// file or Ezra's tables aren't there, so the bot still runs without Ezra.
export function openEzra(path: string, log: Pick<Logger, 'warn'>): Db | null {
  let db: DatabaseSync;
  try {
    db = new DatabaseSync(path, { readOnly: true });
  } catch (err) {
    log.warn({ err, path }, "ezra database can't be opened; Ezra commands are off");
    return null;
  }
  db.exec('PRAGMA busy_timeout = 5000;');
  const found = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'ezra_notes'").get();
  if (!found) {
    log.warn({ path }, 'no Ezra tables in this database; Ezra commands are off');
    db.close();
    return null;
  }
  return db;
}

export type NoteLink = { id: number; title: string; slug: string };

// The public note updated most recently.
export function latestNote(db: Db): NoteLink | undefined {
  return db
    .prepare('SELECT id, title, slug FROM ezra_notes WHERE is_public = 1 ORDER BY updated_at DESC, id DESC LIMIT 1')
    .get() as NoteLink | undefined;
}
