import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOOKS, bookSlug, findBook } from '../src/ezra/books.js';
import { formatPassage, ONE_PASSAGE, parsePassage, type Passage } from '../src/ezra/passage.js';

// Cases ported from Ezra's tests/Starfold.Tests/BibleBooksTests.cs and
// ReferenceParserTests.cs, so chat reads passages as Ezra does.

const EZRA_DATA = new URL('../../Bible/BibleBooks.Data.cs', import.meta.url);

describe('books', () => {
  it('match the LSB totals', () => {
    expect(BOOKS).toHaveLength(66);
    expect(BOOKS.reduce((n, b) => n + b.verses.length, 0)).toBe(1189);
    expect(BOOKS.reduce((n, b) => n + b.verses.reduce((a, v) => a + v, 0), 0)).toBe(31103);
  });

  // Skipped where the site's code isn't next to the bot (e.g. in its image).
  it.skipIf(!existsSync(EZRA_DATA))("match Ezra's Bible/BibleBooks.Data.cs", () => {
    const rows = [...readFileSync(EZRA_DATA, 'utf8').matchAll(/new\((\d+), "([^"]+)", \[([^\]]*)\], \[([^\]]*)\]\)/g)];
    const ezra = rows.map(([, number, name, aliases, verses]) => ({
      number: Number(number),
      name,
      aliases: aliases!.trim() ? aliases!.split(',').map((a) => a.trim().slice(1, -1)) : [],
      verses: verses!.split(',').map(Number),
    }));
    expect(BOOKS).toEqual(ezra);
  });

  it.each([
    ['3 John', 1, 15],
    ['Revelation', 12, 17],
    ['Revelation', 13, 18],
    ['2 Corinthians', 13, 14],
    ['Malachi', 4, 6],
    ['Psalms', 119, 176],
    ['John', 5, 47],
  ])('%s %i has %i verses', (book, chapter, verses) => expect(findBook(book)!.verses[chapter - 1]).toBe(verses));

  it.each([
    ['Genesis', 'Genesis'],
    ['gen', 'Genesis'],
    ['Gen.', 'Genesis'],
    ['Gn', 'Genesis'],
    ['1 Cor', '1 Corinthians'],
    ['1Cor', '1 Corinthians'],
    ['I Corinthians', '1 Corinthians'],
    ['First Corinthians', '1 Corinthians'],
    ['2nd Kings', '2 Kings'],
    ['III John', '3 John'],
    ['1st John', '1 John'],
    ['1 Jn', '1 John'],
    ['Song of Songs', 'Song of Solomon'],
    ['song-of-solomon', 'Song of Solomon'],
    ['Psalm', 'Psalms'],
    ['Phil', 'Philippians'],
    ['Phlm', 'Philemon'],
    ['Jn', 'John'],
    ['Rev', 'Revelation'],
    ['Revelations', 'Revelation'],
  ])('finds %s', (name, book) => expect(findBook(name)?.name).toBe(book));

  it.each(['Jo', 'Jud', 'Ma', 'J', 'Tobit', ''])('finds nothing for %j', (name) =>
    expect(findBook(name)).toBeUndefined(),
  );

  it('slugs names for URLs', () => expect(bookSlug(findBook('Song')!)).toBe('song-of-solomon'));
});

describe('parsePassage', () => {
  const ok = (text: string) => {
    const r = parsePassage(text);
    if ('error' in r) throw new Error(r.error);
    return { ...r.passage, book: r.passage.book.name };
  };
  const error = (text: string) => {
    const r = parsePassage(text);
    return 'error' in r ? r.error : undefined;
  };

  it('reads a book, chapter, verse or verse range', () => {
    expect(ok('Genesis')).toEqual({ book: 'Genesis' });
    expect(ok('Rom 8')).toEqual({ book: 'Romans', chapter: 8 });
    expect(ok('John 3:16')).toEqual({ book: 'John', chapter: 3, verseStart: 16, verseEnd: 16 });
    expect(ok('1 John 4:8')).toEqual({ book: '1 John', chapter: 4, verseStart: 8, verseEnd: 8 });
    expect(ok('Rom 8-8:5')).toEqual({ book: 'Romans', chapter: 8, verseStart: 1, verseEnd: 5 });
  });

  it.each(['John 3:16-18', 'John 3:16–18', 'Jn 3.16 - 18', 'jn3:16-18'])('reads %s as John 3:16-18', (text) =>
    expect(ok(text)).toEqual({ book: 'John', chapter: 3, verseStart: 16, verseEnd: 18 }),
  );

  it.each([
    ['Jude 5', 5, 5],
    ['Jude 3-5', 3, 5],
    ['Jude 1:5', 5, 5],
  ])('reads %s as verses of a one-chapter book', (text, verseStart, verseEnd) =>
    expect(ok(text)).toEqual({ book: 'Jude', chapter: 1, verseStart, verseEnd }),
  );

  it.each(['3 John 1:15', 'John 5:4', 'Acts 8:37', 'Mark 16:9-20', 'Psalm 119:176'])('accepts the LSB verse %s', (text) =>
    expect(error(text)).toBeUndefined(),
  );

  it.each([
    ['Romans 17', 'Romans has 16 chapters.'],
    ['Jude 2:1', 'Jude has 1 chapter.'],
    ['John 3:37', 'John 3 has 36 verses.'],
    ['Revelation 12:18', 'Revelation 12 has 17 verses.'],
    ['Jude 26', 'Jude 1 has 25 verses.'],
    ['John 3:0', 'John 3 has 36 verses.'],
    ['John 3:18-16', 'That range ends before it starts.'],
    ['Rom 9-8', 'That range ends before it starts.'],
    ['John 9999', 'Couldn\'t read "John 9999".'],
    ['Hezekiah 3', 'Unknown book "Hezekiah".'],
    ['Jo 3:16', 'Unknown book "Jo".'],
  ])('rejects %s', (text, message) => expect(error(text)).toBe(message));

  it.each(['Romans 8-9', 'John 3:16-4:2', 'John 3:16; Rom 8', 'John 3:16, 18'])('takes one passage, not %s', (text) =>
    expect(error(text)).toBe(ONE_PASSAGE),
  );

  it.each(['Genesis', 'Romans 8', 'John 3:16', 'John 3:16-18', 'Song of Solomon 2:1', '1 John 4:8'])(
    'formats %s back the same',
    (text) => expect(formatPassage((parsePassage(text) as { passage: Passage }).passage)).toBe(text),
  );
});
