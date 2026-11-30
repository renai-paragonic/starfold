import { DatabaseSync } from 'node:sqlite';
import type { Db } from '../db/index.js';
import type { Logger } from '../logger.js';
import type { Passage } from './passage.js';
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

// A tag (matched case-insensitively, as its column is NOCASE) and how many
// public notes carry it. Undefined when no public note does, so tags used
// only on private notes stay hidden, as on the site.
export function publicTag(db: Db, name: string): { name: string; notes: number } | undefined {
  const row = db
    .prepare(
      `SELECT t.name AS name, COUNT(*) AS notes FROM ezra_tags t
       JOIN ezra_note_tags nt ON nt.tag_id = t.id
       JOIN ezra_notes n ON n.id = nt.note_id AND n.is_public = 1
       WHERE t.name = ? GROUP BY t.id`,
    )
    .get(name) as { name: string; notes: number } | undefined;
  return row;
}

// Public notes whose title, body or a tag contains every word, like Ezra's
// search box (Models/Ezra/NoteSearch.cs). LIKE ignores ASCII case.
export function searchCount(db: Db, words: string[]): number {
  const like = (column: string) => `${column} LIKE ? ESCAPE '\\'`;
  const perWord = `(${like('n.title')} OR ${like('n.body_md')} OR EXISTS (
    SELECT 1 FROM ezra_note_tags nt JOIN ezra_tags t ON t.id = nt.tag_id
    WHERE nt.note_id = n.id AND ${like('t.name')}))`;
  const where = ['n.is_public = 1', ...words.map(() => perWord)].join(' AND ');
  const params = words.flatMap((w) => {
    const pattern = `%${escapeLike(w)}%`;
    return [pattern, pattern, pattern];
  });
  const row = db.prepare(`SELECT COUNT(*) AS n FROM ezra_notes n WHERE ${where}`).get(...params) as { n: number };
  return row.n;
}

// Public notes with a scripture ref that the passage finds, by Ezra's rule
// (NoteRef.Matching): a book finds every ref in it; a chapter also finds the
// whole book; a verse or range also finds its chapter or book, and any
// overlapping verse range.
export function passageCount(db: Db, p: Passage): number {
  const where = ['n.is_public = 1', 'r.book = ?'];
  const params: number[] = [p.book.number];
  if (p.chapter !== undefined) {
    where.push('(r.chapter IS NULL OR r.chapter = ?)');
    params.push(p.chapter);
  }
  if (p.verseStart !== undefined) {
    where.push('(r.chapter IS NULL OR r.verse_start IS NULL OR (r.verse_start <= ? AND r.verse_end >= ?))');
    params.push(p.verseEnd ?? p.verseStart, p.verseStart);
  }
  const row = db
    .prepare(
      `SELECT COUNT(DISTINCT n.id) AS n FROM ezra_notes n JOIN ezra_note_refs r ON r.note_id = n.id
       WHERE ${where.join(' AND ')}`,
    )
    .get(...params) as { n: number };
  return row.n;
}

// "100%_done" -> "100\%\_done", so % and _ match themselves.
const escapeLike = (word: string) => word.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
