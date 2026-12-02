import type { Db } from '../../db/index.js';
import {
  latestNote,
  passageCount,
  publicTag,
  searchCount,
  strongsEntry,
  strongsNoteCount,
  strongsWords,
  type StrongsEntry,
} from '../../ezra/db.js';
import { noteLink, passageLink, searchLink, strongsLink, tagLink } from '../../ezra/links.js';
import { formatPassage, parsePassage } from '../../ezra/passage.js';
import { indexWords, matchWord, normalizeStrongs, type WordIndex } from '../../ezra/strongs.js';
import { MAX_MESSAGE_LENGTH } from '../chat.js';
import type { Builtin } from './builtins.js';

// db is null when Ezra's tables aren't reachable (see openEzra); !ezra still
// works then, since it only needs the URL.
export type EzraDeps = { db: Db | null; url: string; onError: (err: unknown) => void };

const NOT_CONNECTED = "Ezra isn't connected right now.";
const MAX_SEARCH_WORDS = 10; // NoteSearch.MaxWords in Ezra

function lookup(ezra: EzraDeps | undefined, answer: (db: Db, url: string) => string): string {
  if (!ezra?.db) return NOT_CONNECTED;
  try {
    return answer(ezra.db, ezra.url);
  } catch (err) {
    ezra.onError(err);
    return 'Ezra lookup failed.';
  }
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Cuts text to max characters, ending in "…" when it was longer.
function fit(text: string, max: number): string {
  return text.length <= max ? text : text.slice(0, max - 1).trimEnd() + '…';
}

// "G26 ἀγάπη (agápē): love, … · KJV: … · 3 notes: <link>". The definition is
// shortened if need be, so the count and link always fit in one message.
function describeEntry(e: StrongsEntry, notes: number, url: string): string {
  const name = e.transliteration ? `${e.id} ${e.lemma} (${e.transliteration})` : `${e.id} ${e.lemma}`;
  const text = [e.definition, e.kjv_def && `KJV: ${e.kjv_def}`].filter(Boolean).join(' · ');
  const tail = ` · ${notes > 0 ? `${plural(notes, 'note')}: ` : ''}${strongsLink(url, e.id)}`;
  return fit(text ? `${name}: ${text}` : name, MAX_MESSAGE_LENGTH - tail.length) + tail;
}

// The lexicon only changes when Ezra re-imports it, so it's indexed once per
// connection. An empty one isn't kept, so the lookup starts working once the
// import has run (as Ezra's search suggestions do).
const wordIndexes = new WeakMap<Db, WordIndex>();

function wordIndex(db: Db): WordIndex {
  let index = wordIndexes.get(db);
  if (!index) {
    index = indexWords(strongsWords(db));
    if (index.length > 0) wordIndexes.set(db, index);
  }
  return index;
}

export const ezraBuiltins: Record<string, Builtin> = {
  ezra: {
    permission: 'everyone',
    cooldownS: 5,
    usage: '!ezra',
    description: "Links to Ezra, the channel's Bible study notes.",
    run: ({ ezra, msg }) => (ezra ? `Follow along with ${msg.channel}'s notes: ${ezra.url}` : NOT_CONNECTED),
  },

  latest: {
    permission: 'everyone',
    cooldownS: 10,
    usage: '!latest',
    description: 'Links the newest public note in Ezra.',
    run: ({ ezra }) =>
      lookup(ezra, (db, url) => {
        const note = latestNote(db);
        return note ? `Latest note: ${note.title} ${noteLink(url, note.id, note.slug)}` : 'No public notes yet.';
      }),
  },

  // !strongs G26 or !strongs agape (by transliteration, as Ezra's search box).
  strongs: {
    permission: 'everyone',
    cooldownS: 10,
    usage: '!strongs G26 or !strongs agape',
    description:
      "Looks up a Strong's number, or a transliterated Greek or Hebrew word: its definition, how many notes use it, and a link to Ezra's lexicon.",
    run: ({ ezra, args }) => {
      const query = args[0];
      if (!query) return 'Usage: !strongs G26 or !strongs agape';
      return lookup(ezra, (db, url) => {
        const id = normalizeStrongs(query);
        if (id) {
          const entry = strongsEntry(db, id);
          return entry ? describeEntry(entry, strongsNoteCount(db, id), url) : `${id} isn't in the lexicon.`;
        }
        const matches = matchWord(wordIndex(db), query);
        if (matches.length === 0) return `No Strong's entry matches "${query}".`;
        if (matches.length === 1) {
          const entry = strongsEntry(db, matches[0]!.id)!;
          return describeEntry(entry, strongsNoteCount(db, entry.id), url);
        }
        const list = matches.map((m) => `${m.id} ${m.transliteration}`).join(', ');
        return `${query}: ${list}. Try !strongs ${matches[0]!.id}`;
      });
    },
  },

  // !tag grace: public notes with a tag. Chat splits on whitespace, so the
  // joined words match Ezra's tag names (trimmed, single-spaced).
  tag: {
    permission: 'everyone',
    cooldownS: 10,
    usage: '!tag grace',
    description: 'Counts the public notes with a tag, and links them.',
    run: ({ ezra, args }) => {
      const name = args.join(' ').normalize('NFC');
      if (!name) return 'Usage: !tag name';
      return lookup(ezra, (db, url) => {
        const tag = publicTag(db, name);
        return tag ? `${plural(tag.notes, 'note')} tagged ${tag.name}: ${tagLink(url, tag.name)}` : `No notes tagged ${name} yet.`;
      });
    },
  },

  // !search living water: public notes with every word in the title, body
  // or a tag, as Ezra's search box. Ezra uses at most 10 distinct words.
  search: {
    permission: 'everyone',
    cooldownS: 10,
    usage: '!search living water',
    description: "Counts the public notes with every word in their title, text or tags, and links Ezra's search.",
    run: ({ ezra, args }) => {
      // Distinct, ignoring case; the first spelling wins, as in Ezra.
      const words = args.filter((w, i) => args.findIndex((x) => x.toLowerCase() === w.toLowerCase()) === i);
      words.splice(MAX_SEARCH_WORDS);
      if (words.length === 0) return 'Usage: !search words';
      const q = words.join(' ');
      const shown = fit(q, 60);
      return lookup(ezra, (db, url) => {
        const n = searchCount(db, words);
        return n > 0 ? `${plural(n, 'note')} match "${shown}": ${searchLink(url, q)}` : `No notes match "${shown}".`;
      });
    },
  },

  // !notes John 3:16: public notes on a passage (one book, chapter, verse or
  // verse range), counted as Ezra's search counts a ref chip.
  notes: {
    permission: 'everyone',
    cooldownS: 10,
    usage: '!notes John 3:16',
    description: 'Counts the public notes on a passage (a book, chapter, verse or verse range), and links them.',
    run: ({ ezra, args }) => {
      const text = args.join(' ');
      if (!text) return 'Usage: !notes John 3:16';
      const parsed = parsePassage(text);
      if ('error' in parsed) return fit(parsed.error, 100);
      const ref = formatPassage(parsed.passage);
      return lookup(ezra, (db, url) => {
        const n = passageCount(db, parsed.passage);
        return n > 0 ? `${plural(n, 'note')} on ${ref}: ${passageLink(url, ref)}` : `No notes on ${ref} yet.`;
      });
    },
  },
};
