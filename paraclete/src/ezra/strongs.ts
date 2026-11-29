// Strong's numbers and word lookup, ported from Ezra so chat finds what the
// site's search box finds. Keep in step with Bible/StrongsParser.cs and
// Bible/StrongsWords.cs.

// "G26" (Greek) and "H430" (Hebrew). Any casing and leading zeros are
// accepted ("g0026" -> "G26"). Up to four digits after the zeros.
const NUMBER = /^\s*([GgHh])0*([1-9]\d{0,3})\s*$/;

export function normalizeStrongs(text: string): string | null {
  const m = NUMBER.exec(text);
  return m ? m[1]!.toUpperCase() + m[2] : null;
}

export type StrongsWord = { id: string; lemma: string; transliteration: string | null };

export type WordIndex = { entry: StrongsWord; key: string }[];

export const MAX_WORD_MATCHES = 5;

// Lowercase ASCII letters only: accents and breathing marks dropped, and the
// Hebrew file's long-vowel spellings shortened ("ʼĕlôhîym" -> "elohim").
// ç is samekh (s), ᵉ a reduced vowel (e).
export function fold(text: string): string {
  const letters = text
    .replace(/[çÇ]/g, 's')
    .replace(/ᵉ/g, 'e')
    .replace(/ˢ/g, 's')
    .normalize('NFD')
    .replace(/[^A-Za-z]/g, '')
    .toLowerCase();
  return letters.replace(/iy/g, 'i').replace(/ow/g, 'o').replace(/uw/g, 'u');
}

// Indexes the lexicon once; entries without a transliteration are skipped.
export function indexWords(entries: StrongsWord[]): WordIndex {
  return entries.filter((e) => e.transliteration !== null).map((entry) => ({ entry, key: fold(entry.transliteration!) }));
}

// Exact matches from 3 letters, then (from 4 letters) transliterations that
// start with the word, shortest first, Greek before Hebrew, then by number.
export function matchWord(index: WordIndex, word: string): StrongsWord[] {
  if (/\d/.test(word)) return [];
  const key = fold(word);
  if (key.length < 3) return [];
  const exact = (x: { key: string }) => (x.key === key ? 0 : 1);
  const greek = (e: StrongsWord) => (e.id[0] === 'G' ? 0 : 1);
  return index
    .filter((x) => x.key === key || (key.length >= 4 && x.key.startsWith(key)))
    .sort(
      (a, b) =>
        exact(a) - exact(b) ||
        a.key.length - b.key.length ||
        greek(a.entry) - greek(b.entry) ||
        Number(a.entry.id.slice(1)) - Number(b.entry.id.slice(1)),
    )
    .slice(0, MAX_WORD_MATCHES)
    .map((x) => x.entry);
}
