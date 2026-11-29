import { describe, expect, it } from 'vitest';
import { fold, indexWords, MAX_WORD_MATCHES, matchWord, normalizeStrongs } from '../src/ezra/strongs.js';

// Cases ported from Ezra's tests/Starfold.Tests/StrongsWordsTests.cs and
// StrongsTests.cs, so chat matches what Ezra's search box finds.
describe('normalizeStrongs', () => {
  it('accepts any casing, leading zeros and padding', () => {
    expect(normalizeStrongs('G26')).toBe('G26');
    expect(normalizeStrongs('g0026')).toBe('G26');
    expect(normalizeStrongs(' h430 ')).toBe('H430');
    expect(normalizeStrongs('h08674')).toBe('H8674');
  });

  it('rejects anything else', () => {
    for (const text of ['', 'G', 'G0', 'G 26', 'A26', 'G12345', 'Gen 1', 'Ga 2', 'G26a', 'agape', '26']) {
      expect(normalizeStrongs(text)).toBeNull();
    }
  });
});

describe('fold', () => {
  it.each([
    ['agápē', 'agape'],
    ['ʼĕlôhîym', 'elohim'],
    ['shâlôwm', 'shalom'],
    ['chêçêd', 'chesed'],
    ['Yᵉhôvâh yirʼeh', 'yehovahyireh'],
    ['praÿs', 'prays'],
  ])('%s -> %s', (translit, folded) => expect(fold(translit)).toBe(folded));
});

describe('matchWord', () => {
  const index = indexWords(
    (
      [
        ['G25', 'agapáō'],
        ['G26', 'agápē'],
        ['G27', 'agapētós'],
        ['G2316', 'theós'],
        ['G2318', 'theosebḗs'],
        ['G5485', 'cháris'],
        ['H410', 'ʼêl'],
        ['H430', 'ʼĕlôhîym'],
        ['H2617', 'chêçêd'],
        ['H2618', 'Cheçed'],
        ['H3068', 'Yᵉhôvâh'],
        ['H3070', 'Yᵉhôvâh yirʼeh'],
        ['H7965', 'shâlôwm'],
        ['H5512', 'Çîyn'],
      ] as const
    ).map(([id, transliteration]) => ({ id, lemma: 'x', transliteration })),
  );
  const ids = (word: string) => matchWord(index, word).map((e) => e.id);

  it.each([
    ['agape', 'G26'],
    ['Agápē', 'G26'],
    ['elohim', 'H430'],
    ['elohiym', 'H430'],
    ['shalom', 'H7965'],
  ])('finds %s by transliteration', (word, id) => expect(ids(word)[0]).toBe(id));

  it('puts exact matches before longer ones', () => expect(ids('agape')).toEqual(['G26', 'G27']));

  it('matches prefixes from four letters, shortest first', () => {
    expect(ids('agap')).toEqual(['G26', 'G25', 'G27']);
    expect(ids('yehovah')).toEqual(['H3068', 'H3070']);
    expect(ids('aga')).toEqual([]);
  });

  it('orders equal matches by number', () => expect(ids('chesed')).toEqual(['H2617', 'H2618']));

  it.each(['el', 'the', 'g26', '3:16', ''])('finds nothing for %j', (word) => expect(ids(word)).toEqual([]));

  it('caps the matches', () => {
    const many = indexWords(
      Array.from({ length: 9 }, (_, i) => ({ id: `G${i + 1}`, lemma: 'x', transliteration: `logos${i + 1}` })),
    );
    expect(matchWord(many, 'logos')).toHaveLength(MAX_WORD_MATCHES);
  });

  it('skips entries without a transliteration', () =>
    expect(indexWords([{ id: 'G1', lemma: 'x', transliteration: null }])).toEqual([]));
});
