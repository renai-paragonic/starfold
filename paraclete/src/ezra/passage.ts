import { findBook, type BibleBook } from './books.js';

// One passage within one chapter: a whole book, a chapter, a verse or a
// verse range. A single verse has verseEnd === verseStart.
export type Passage = { book: BibleBook; chapter?: number; verseStart?: number; verseEnd?: number };

// "Genesis", "Romans 8", "John 3:16", "John 3:16-18", as ScriptureRef.Format,
// which is also what Ezra's search reads back.
export function formatPassage(p: Passage): string {
  if (p.chapter === undefined) return p.book.name;
  if (p.verseStart === undefined) return `${p.book.name} ${p.chapter}`;
  const verses = p.verseEnd === p.verseStart ? `${p.verseStart}` : `${p.verseStart}-${p.verseEnd}`;
  return `${p.book.name} ${p.chapter}:${verses}`;
}

// Ezra's reference regex (Bible/ReferenceParser.cs): the book is everything
// before the first chapter number and can't end in a digit, so "1 John 3:16"
// reads as "1 John" + "3:16" and "John 9999" doesn't become "John 9" + 999.
const REFERENCE =
  /^(?<book>.*?[^\d\s].*?)(?<!\d)(?:\s*(?<c1>\d{1,3})(?:\s*[:.]\s*(?<v1>\d{1,3}))?(?:\s*[-–—]\s*(?<c2>\d{1,3})(?:\s*[:.]\s*(?<v2>\d{1,3}))?)?)?$/;

export const ONE_PASSAGE = 'One passage at a time, within one chapter, like John 3:16-18.';

// Parses one passage, as ReferenceParser.ParseOne does, with its checks and
// error wording. Lists (; and ,) and ranges across chapters aren't taken.
export function parsePassage(text: string): { passage: Passage } | { error: string } {
  text = text.trim();
  if (/[;,]/.test(text)) return { error: ONE_PASSAGE };
  const m = REFERENCE.exec(text);
  if (!m?.groups) return { error: `Couldn't read "${text}".` };
  const g = m.groups;

  const bookText = g.book!.trim();
  const book = findBook(bookText);
  if (!book) return { error: `Unknown book "${bookText}".` };
  if (g.c1 === undefined) return { passage: { book } };

  const num = (s: string | undefined) => (s === undefined ? undefined : Number(s));
  let c1 = num(g.c1)!;
  let v1 = num(g.v1);
  let c2: number;
  let v2: number | undefined;
  if (g.c2 === undefined) [c2, v2] = [c1, v1];
  else if (g.v2 !== undefined) [c2, v2] = [num(g.c2)!, num(g.v2)];
  else if (v1 !== undefined) [c2, v2] = [c1, num(g.c2)]; // 3:16-18: the end is a verse
  else [c2, v2] = [num(g.c2)!, undefined]; // 8-9: the end is a chapter

  // One-chapter books: "Jude 5" and "Jude 3-5" are verses.
  const chapters = book.verses.length;
  if (chapters === 1 && v1 === undefined && v2 === undefined) {
    [v1, v2] = [c1, c2];
    c1 = c2 = 1;
  }

  const versesIn = (c: number) => book.verses[c - 1]!;
  if (c1 < 1 || c1 > chapters || c2 < 1 || c2 > chapters)
    return { error: `${book.name} has ${chapters} chapter${chapters === 1 ? '' : 's'}.` };
  if (v1 !== undefined && (v1 < 1 || v1 > versesIn(c1))) return { error: `${book.name} ${c1} has ${versesIn(c1)} verses.` };
  if (v2 !== undefined && (v2 < 1 || v2 > versesIn(c2))) return { error: `${book.name} ${c2} has ${versesIn(c2)} verses.` };
  if (c2 < c1 || (c2 === c1 && v1 !== undefined && v2! < v1)) return { error: 'That range ends before it starts.' };
  if (c2 !== c1) return { error: ONE_PASSAGE };

  if (v1 === undefined && v2 === undefined) return { passage: { book, chapter: c1 } };
  return { passage: { book, chapter: c1, verseStart: v1 ?? 1, verseEnd: v2 } }; // "8-8:5" starts at verse 1
}
