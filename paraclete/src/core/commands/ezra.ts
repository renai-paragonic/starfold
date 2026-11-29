import type { Db } from '../../db/index.js';
import { latestNote } from '../../ezra/db.js';
import { noteLink } from '../../ezra/links.js';
import type { Builtin } from './builtins.js';

// db is null when Ezra's tables aren't reachable (see openEzra); !ezra still
// works then, since it only needs the URL.
export type EzraDeps = { db: Db | null; url: string; onError: (err: unknown) => void };

const NOT_CONNECTED = "Ezra isn't connected right now.";

function lookup(ezra: EzraDeps | undefined, answer: (db: Db, url: string) => string): string {
  if (!ezra?.db) return NOT_CONNECTED;
  try {
    return answer(ezra.db, ezra.url);
  } catch (err) {
    ezra.onError(err);
    return 'Ezra lookup failed.';
  }
}

export const ezraBuiltins: Record<string, Builtin> = {
  ezra: {
    permission: 'everyone',
    cooldownS: 5,
    run: ({ ezra, msg }) => (ezra ? `Follow along with ${msg.channel}'s notes: ${ezra.url}` : NOT_CONNECTED),
  },

  latest: {
    permission: 'everyone',
    cooldownS: 10,
    run: ({ ezra }) =>
      lookup(ezra, (db, url) => {
        const note = latestNote(db);
        return note ? `Latest note: ${note.title} ${noteLink(url, note.id, note.slug)}` : 'No public notes yet.';
      }),
  },
};
