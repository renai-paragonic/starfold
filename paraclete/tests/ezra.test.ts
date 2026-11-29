import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAlertHub } from '../src/core/alerts/alerts.js';
import type { ChatMessage } from '../src/core/chat.js';
import type { EzraDeps } from '../src/core/commands/ezra.js';
import { createCommandHandler } from '../src/core/commands/registry.js';
import type { LiveData } from '../src/core/commands/templates.js';
import { openDb } from '../src/db/index.js';
import { openEzra } from '../src/ezra/db.js';
import { addNote, addStrongs, EZRA_SCHEMA, tagStrongs } from './ezra-fixture.js';

const URL = 'https://example.test/ezra';

let ezraDb: DatabaseSync;
let errors: unknown[];
// null: the handler gets no Ezra deps at all.
let chat: (text: string, ezra?: EzraDeps | null) => Promise<string[]>;

beforeEach(() => {
  ezraDb = new DatabaseSync(':memory:');
  ezraDb.exec(EZRA_SCHEMA);
  errors = [];
  chat = async (text, ezra = { db: ezraDb, url: URL, onError: (err) => errors.push(err) }) => {
    const handle = createCommandHandler({
      db: openDb(':memory:'),
      live: {} as LiveData,
      alerts: { hub: createAlertHub(), mediaExists: () => false },
      ezra: ezra ?? undefined,
    });
    const msg: ChatMessage = {
      id: 'm',
      text,
      userId: 'u1',
      userLogin: 'viewer',
      userDisplayName: 'Viewer',
      badges: {},
      channel: 'Streamer',
    };
    const replies: string[] = [];
    await handle(msg, (t) => replies.push(t));
    return replies;
  };
});

describe('openEzra', () => {
  let dir: string;
  const warnings: unknown[] = [];
  const log = { warn: (...args: unknown[]) => void warnings.push(args) };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'paraclete-ezra-'));
    warnings.length = 0;
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const makeDb = (schema: string) => {
    const path = join(dir, 'starfold.db');
    const db = new DatabaseSync(path);
    db.exec(schema);
    db.close();
    return path;
  };

  it('opens a database with Ezra tables, read-only', () => {
    const db = openEzra(makeDb(EZRA_SCHEMA), log);
    expect(db).not.toBeNull();
    expect(() => addNote(db!, { title: 'x', isPublic: true, updatedAt: '2026-01-01' })).toThrow(/readonly/);
    db!.close();
    expect(warnings).toEqual([]);
  });

  it('returns null, with a warning, for a missing file or a database without Ezra', () => {
    expect(openEzra(join(dir, 'missing.db'), log)).toBeNull();
    expect(openEzra(makeDb('CREATE TABLE commands (name TEXT);'), log)).toBeNull();
    expect(warnings).toHaveLength(2);
  });
});

describe('!ezra', () => {
  it('links to Ezra, even without its database', async () => {
    expect(await chat('!ezra')).toEqual([`Follow along with Streamer's notes: ${URL}`]);
    expect(await chat('!ezra', { db: null, url: URL, onError: () => {} })).toEqual([
      `Follow along with Streamer's notes: ${URL}`,
    ]);
  });

  it("says so when Ezra isn't set up at all", async () => {
    expect(await chat('!ezra', null)).toEqual(["Ezra isn't connected right now."]);
  });
});

describe('!latest', () => {
  it('links the most recently updated public note', async () => {
    addNote(ezraDb, { title: 'Old', isPublic: true, updatedAt: '2026-11-01 10:00:00' });
    const id = addNote(ezraDb, { title: 'Grace Abounds', isPublic: true, updatedAt: '2026-11-20 10:00:00' });
    addNote(ezraDb, { title: 'Secret', isPublic: false, updatedAt: '2026-11-28 10:00:00' });
    expect(await chat('!latest')).toEqual([`Latest note: Grace Abounds ${URL}/notes/${id}/grace-abounds`]);
  });

  it('has nothing to show without public notes', async () => {
    addNote(ezraDb, { title: 'Secret', isPublic: false, updatedAt: '2026-11-28 10:00:00' });
    expect(await chat('!latest')).toEqual(['No public notes yet.']);
  });

  it("says when Ezra isn't connected", async () => {
    expect(await chat('!latest', { db: null, url: URL, onError: () => {} })).toEqual([
      "Ezra isn't connected right now.",
    ]);
  });

  it('reports a failed lookup and passes the error on', async () => {
    const broken = new DatabaseSync(':memory:');
    broken.exec('CREATE TABLE ezra_notes (id INTEGER);'); // no is_public column
    expect(await chat('!latest', { db: broken, url: URL, onError: (err) => errors.push(err) })).toEqual([
      'Ezra lookup failed.',
    ]);
    expect(errors).toHaveLength(1);
  });
});

describe('!strongs', () => {
  const agape = {
    id: 'G26',
    lemma: 'ἀγάπη',
    transliteration: 'agápē',
    definition: 'love, i.e. affection or benevolence; specially (plural) a love-feast',
    kjvDef: '(feast of) charity(-ably), dear, love',
  };
  const AGAPE_TEXT =
    'G26 ἀγάπη (agápē): love, i.e. affection or benevolence; specially (plural) a love-feast · KJV: (feast of) charity(-ably), dear, love';

  beforeEach(() => {
    addStrongs(ezraDb, agape);
    addStrongs(ezraDb, { id: 'G27', lemma: 'ἀγαπητός', transliteration: 'agapētós', definition: 'beloved' });
    addStrongs(ezraDb, { id: 'H7965', lemma: 'שָׁלוֹם', transliteration: 'shâlôwm', definition: 'safe, i.e. well, happy' });
  });

  it('shows an entry by number, with its public notes', async () => {
    const a = addNote(ezraDb, { title: 'Love', isPublic: true, updatedAt: '2026-11-01' });
    const b = addNote(ezraDb, { title: 'More love', isPublic: true, updatedAt: '2026-11-02' });
    const c = addNote(ezraDb, { title: 'Secret', isPublic: false, updatedAt: '2026-11-03' });
    for (const id of [a, b, c]) tagStrongs(ezraDb, id, 'G26');
    expect(await chat('!strongs g0026')).toEqual([`${AGAPE_TEXT} · 2 notes: ${URL}/strongs/G26`]);
  });

  it('links the entry even without notes', async () => {
    expect(await chat('!strongs H7965')).toEqual([
      `H7965 שָׁלוֹם (shâlôwm): safe, i.e. well, happy · ${URL}/strongs/H7965`,
    ]);
    const secret = addNote(ezraDb, { title: 'Secret', isPublic: false, updatedAt: '2026-11-03' });
    tagStrongs(ezraDb, secret, 'H7965');
    expect(await chat('!strongs H7965')).toEqual([
      `H7965 שָׁלוֹם (shâlôwm): safe, i.e. well, happy · ${URL}/strongs/H7965`,
    ]);
  });

  it('finds one entry by word, or lists several', async () => {
    expect(await chat('!strongs shalom')).toEqual([
      `H7965 שָׁלוֹם (shâlôwm): safe, i.e. well, happy · ${URL}/strongs/H7965`,
    ]);
    expect(await chat('!strongs agape')).toEqual(['agape: G26 agápē, G27 agapētós. Try !strongs G26']);
  });

  it('says when nothing matches', async () => {
    expect(await chat('!strongs')).toEqual(['Usage: !strongs G26 or !strongs agape']);
    expect(await chat('!strongs G9999')).toEqual(["G9999 isn't in the lexicon."]);
    expect(await chat('!strongs zzzz')).toEqual(['No Strong\'s entry matches "zzzz".']);
  });

  it('shortens a long definition so the count and link still fit', async () => {
    addStrongs(ezraDb, { id: 'H1', lemma: 'אָב', transliteration: 'ʼâb', definition: 'father '.repeat(100) });
    const note = addNote(ezraDb, { title: 'Father', isPublic: true, updatedAt: '2026-11-01' });
    tagStrongs(ezraDb, note, 'H1');
    const [reply] = await chat('!strongs H1');
    expect(reply).toHaveLength(500);
    expect(reply!.endsWith(`… · 1 note: ${URL}/strongs/H1`)).toBe(true);
  });

  it("says when Ezra isn't connected", async () => {
    expect(await chat('!strongs G26', { db: null, url: URL, onError: () => {} })).toEqual([
      "Ezra isn't connected right now.",
    ]);
  });
});
