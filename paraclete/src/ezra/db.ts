import { DatabaseSync } from 'node:sqlite';
import type { Db } from '../db/index.js';
import type { Logger } from '../logger.js';
import type { StrongsWord } from './strongs.js';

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

export type StrongsEntry = {
  id: string;
  lemma: string;
  transliteration: string | null;
  definition: string | null;
  kjv_def: string | null;
};

export function strongsEntry(db: Db, id: string): StrongsEntry | undefined {
  return db
    .prepare('SELECT id, lemma, transliteration, definition, kjv_def FROM ezra_strongs WHERE id = ?')
    .get(id) as StrongsEntry | undefined;
}

// Every entry's id, lemma and transliteration, for the word lookup.
export function strongsWords(db: Db): StrongsWord[] {
  return db.prepare('SELECT id, lemma, transliteration FROM ezra_strongs').all() as StrongsWord[];
}

// Public notes tagged with a Strong's number.
export function strongsNoteCount(db: Db, id: string): number {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS n FROM ezra_note_strongs s JOIN ezra_notes n ON n.id = s.note_id
       WHERE s.strongs_id = ? AND n.is_public = 1`,
    )
    .get(id) as { n: number };
  return row.n;
}
