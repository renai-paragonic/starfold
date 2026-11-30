import type { DatabaseSync } from 'node:sqlite';

// Ezra's tables as EF Core creates them, copied from a dev db's sqlite_master
// (2026-11-29). If Ezra's migrations change a column the bot reads, update
// this too.
export const EZRA_SCHEMA = `
CREATE TABLE "ezra_notes" (
    "id" INTEGER NOT NULL CONSTRAINT "PK_ezra_notes" PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "body_md" TEXT NOT NULL,
    "is_public" INTEGER NOT NULL,
    "created_at" TEXT NOT NULL,
    "updated_at" TEXT NOT NULL
, "logos_id" TEXT NULL);
CREATE TABLE "ezra_strongs" (
    "id" TEXT NOT NULL CONSTRAINT "PK_ezra_strongs" PRIMARY KEY,
    "lemma" TEXT NOT NULL,
    "transliteration" TEXT NULL,
    "definition" TEXT NULL
, "derivation" TEXT NULL, "kjv_def" TEXT NULL);
CREATE TABLE "ezra_tags" (
    "id" INTEGER NOT NULL CONSTRAINT "PK_ezra_tags" PRIMARY KEY AUTOINCREMENT,
    "name" TEXT COLLATE NOCASE NOT NULL
);
CREATE TABLE "ezra_note_refs" (
    "id" INTEGER NOT NULL CONSTRAINT "PK_ezra_note_refs" PRIMARY KEY AUTOINCREMENT,
    "note_id" INTEGER NOT NULL,
    "book" INTEGER NOT NULL,
    "chapter" INTEGER NULL,
    "verse_start" INTEGER NULL,
    "verse_end" INTEGER NULL,
    CONSTRAINT "FK_ezra_note_refs_ezra_notes_note_id" FOREIGN KEY ("note_id") REFERENCES "ezra_notes" ("id") ON DELETE CASCADE
);
CREATE TABLE "ezra_note_strongs" (
    "note_id" INTEGER NOT NULL,
    "strongs_id" TEXT NOT NULL,
    CONSTRAINT "PK_ezra_note_strongs" PRIMARY KEY ("note_id", "strongs_id"),
    CONSTRAINT "FK_ezra_note_strongs_ezra_notes_note_id" FOREIGN KEY ("note_id") REFERENCES "ezra_notes" ("id") ON DELETE CASCADE,
    CONSTRAINT "FK_ezra_note_strongs_ezra_strongs_strongs_id" FOREIGN KEY ("strongs_id") REFERENCES "ezra_strongs" ("id") ON DELETE CASCADE
);
CREATE TABLE "ezra_note_tags" (
    "note_id" INTEGER NOT NULL,
    "tag_id" INTEGER NOT NULL,
    CONSTRAINT "PK_ezra_note_tags" PRIMARY KEY ("note_id", "tag_id"),
    CONSTRAINT "FK_ezra_note_tags_ezra_notes_note_id" FOREIGN KEY ("note_id") REFERENCES "ezra_notes" ("id") ON DELETE CASCADE,
    CONSTRAINT "FK_ezra_note_tags_ezra_tags_tag_id" FOREIGN KEY ("tag_id") REFERENCES "ezra_tags" ("id") ON DELETE CASCADE
);
`;

export type FixtureNote = { title: string; isPublic: boolean; updatedAt: string; body?: string };

// Adds a note and returns its id. The slug is the title, lowercased and dashed.
export function addNote(db: DatabaseSync, n: FixtureNote): number {
  const slug = n.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const r = db
    .prepare(
      'INSERT INTO ezra_notes (title, slug, body_md, is_public, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .run(n.title, slug, n.body ?? '', n.isPublic ? 1 : 0, n.updatedAt, n.updatedAt);
  return Number(r.lastInsertRowid);
}

export type FixtureStrongs = {
  id: string;
  lemma?: string;
  transliteration?: string | null;
  definition?: string | null;
  kjvDef?: string | null;
};

export function addStrongs(db: DatabaseSync, e: FixtureStrongs): void {
  db.prepare('INSERT INTO ezra_strongs (id, lemma, transliteration, definition, kjv_def) VALUES (?, ?, ?, ?, ?)').run(
    e.id,
    e.lemma ?? 'x',
    e.transliteration ?? null,
    e.definition ?? null,
    e.kjvDef ?? null,
  );
}

export function tagStrongs(db: DatabaseSync, noteId: number, strongsId: string): void {
  db.prepare('INSERT INTO ezra_note_strongs (note_id, strongs_id) VALUES (?, ?)').run(noteId, strongsId);
}

// Tags a note, creating the tag (with this casing) if it's new.
export function tagNote(db: DatabaseSync, noteId: number, name: string): void {
  db.prepare('INSERT INTO ezra_tags (name) SELECT ? WHERE NOT EXISTS (SELECT 1 FROM ezra_tags WHERE name = ?)').run(
    name,
    name,
  );
  db.prepare('INSERT INTO ezra_note_tags (note_id, tag_id) SELECT ?, id FROM ezra_tags WHERE name = ?').run(noteId, name);
}

// Tags a note with a scripture ref: [book] is a whole book, [book, chapter] a
// chapter, [book, chapter, v1, v2] a verse range (v1 === v2 for one verse).
export function refNote(db: DatabaseSync, noteId: number, ref: [number, number?, number?, number?]): void {
  const [book, chapter = null, verseStart = null, verseEnd = null] = ref;
  db.prepare('INSERT INTO ezra_note_refs (note_id, book, chapter, verse_start, verse_end) VALUES (?, ?, ?, ?, ?)').run(
    noteId,
    book,
    chapter,
    verseStart,
    verseEnd,
  );
}
