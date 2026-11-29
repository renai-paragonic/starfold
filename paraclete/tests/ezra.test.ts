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
import { addNote, EZRA_SCHEMA } from './ezra-fixture.js';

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
