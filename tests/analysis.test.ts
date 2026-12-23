import { describe, expect, it } from 'vitest';
import { applyGuess, guessByFrequency, solveSubstitution, type Progress } from '../src/analysis/breakSubstitution.ts';
import { breakVigenere, coincidenceByLength, distanceFactors, kasiski, shortestPeriod } from '../src/analysis/breakVigenere.ts';
import { cribDrag } from '../src/analysis/cribDrag.ts';
import {
  allShifts,
  bestShift,
  chiSquared,
  englishScore,
  indexOfCoincidence,
  LETTER_FREQUENCY,
  letterCounts,
  TRIGRAM_LOG,
} from '../src/analysis/frequency.ts';
import { between, pick, seeded, shuffle } from '../src/analysis/random.ts';
import { ALPHABET, lettersOnly } from '../src/crypto/alphabet.ts';
import { fromText, xor } from '../src/crypto/bytes.ts';
import { caesarEncrypt } from '../src/crypto/caesar.ts';
import { substitute } from '../src/crypto/substitution.ts';
import { vigenereEncrypt } from '../src/crypto/vigenere.ts';
import { PUZZLES } from '../src/practice/puzzles.ts';

const text = PUZZLES[0]!.plain;

describe('letter statistics', () => {
  it('ships a sane English model', () => {
    expect(LETTER_FREQUENCY.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 3);
    expect(ALPHABET[LETTER_FREQUENCY.indexOf(Math.max(...LETTER_FREQUENCY))]).toBe('E');
    expect(TRIGRAM_LOG).toHaveLength(26 ** 3);
    const the = (19 * 26 + 7) * 26 + 4;
    expect(TRIGRAM_LOG[the]).toBe(Math.max(...TRIGRAM_LOG));
  });

  it('counts letters whatever their case', () => {
    expect(letterCounts('Aab!').slice(0, 3)).toEqual([2, 1, 0]);
  });

  it('tells English from flat text by coincidence', () => {
    expect(indexOfCoincidence(text)).toBeGreaterThan(0.058);
    expect(indexOfCoincidence(ALPHABET.repeat(20))).toBeLessThan(0.039);
    expect(indexOfCoincidence('A')).toBe(0);
  });

  it('scores English above scrambled text', () => {
    expect(englishScore(text)).toBeGreaterThan(-3.9);
    expect(englishScore(shuffle(seeded(1), [...lettersOnly(text)]).join(''))).toBeLessThan(-4.3);
    expect(englishScore('AB')).toBeLessThan(-8);
    expect(chiSquared('')).toBe(Infinity);
  });
});

describe('breaking Caesar', () => {
  it('lists all 26 shifts and finds the right one every time', () => {
    for (let shift = 0; shift < 26; shift++) {
      const cipher = caesarEncrypt('Meet me by the old lighthouse after the storm has passed', shift);
      expect(allShifts(cipher)).toHaveLength(26);
      expect(bestShift(cipher).shift).toBe(shift);
    }
  });
});

describe('breaking Vigenère', () => {
  it('finds repeated sequences and what divides their distances', () => {
    const repeats = kasiski('ABCDEABCFFABC');
    expect(repeats[0]).toEqual({ sequence: 'ABC', positions: [0, 5, 10], distances: [5, 5] });
    expect(distanceFactors(repeats, 6).find((f) => f.length === 5)!.share).toBe(1);
    expect(distanceFactors([], 4).every((f) => f.share === 0)).toBe(true);
  });

  it('shows a peak in coincidence at the key length', () => {
    const ics = coincidenceByLength(vigenereEncrypt(text, 'HARBOR'), 8);
    const best = ics.reduce((a, b) => (b.ic > a.ic ? b : a));
    expect(best.length).toBe(6);
  });

  it('collapses a repeated key', () => {
    expect(shortestPeriod('LEMONLEMON')).toBe('LEMON');
    expect(shortestPeriod('AAAA')).toBe('A');
    expect(shortestPeriod('ABCAB')).toBe('ABCAB');
  });

  it.each(['K', 'KEY', 'LEMON', 'HARBOR', 'CIPHERS'])('recovers the key %s from every puzzle text', (key) => {
    for (const puzzle of PUZZLES) expect(breakVigenere(vigenereEncrypt(puzzle.plain, key)).key).toBe(key);
  });
});

describe('breaking substitution', () => {
  const key = 'QWERTYUIOPASDFGHJKLZXCVBNM';

  it('starts by pairing the most common letters', () => {
    const guess = guessByFrequency(substitute(text, key));
    expect(new Set(guess).size).toBe(26);
    const counts = letterCounts(substitute(text, key));
    expect(guess[counts.indexOf(Math.max(...counts))]).toBe('E');
  });

  it.each(PUZZLES.map((p) => [p.title, p.plain] as const))('solves "%s"', (_, plain) => {
    const cipher = substitute(plain, key);
    let last: Progress | undefined;
    let previous = -Infinity;
    for (const progress of solveSubstitution(cipher, seeded(7))) {
      expect(progress.score).toBeGreaterThanOrEqual(previous);
      previous = progress.score;
      last = progress;
    }
    expect(last!.done).toBe(true);
    const solved = lettersOnly(applyGuess(cipher, last!.guess));
    const right = [...lettersOnly(plain)].filter((letter, i) => letter === solved[i]).length;
    // Letters that appear once or twice can stay swapped, so ask for 97%, not perfection.
    expect(right / solved.length).toBeGreaterThan(0.97);
  });

  it('leaves unknown letters as dots', () => {
    expect(applyGuess('Ab, c!', 'XY' + '.'.repeat(24))).toBe('XY, .!');
  });
});

describe('crib dragging', () => {
  it('reveals the other message where the guess is right', () => {
    const [a, b] = ['send the boats at nine', 'keep the harbour light'].map(fromText) as [Uint8Array, Uint8Array];
    const hits = cribDrag(xor(a, b), 'harbour');
    const right = hits.find((h) => h.offset === 9)!;
    expect(right.text).toBe('boats a');
    expect(right.plausible).toBe(true);
    expect(hits).toHaveLength(22 - 7 + 1);
    expect(cribDrag(xor(a, b), '')).toEqual([]);
  });
});

describe('seeded random', () => {
  it('repeats for the same seed and stays in range', () => {
    const [a, b] = [seeded(5), seeded(5)];
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    for (let i = 0; i < 200; i++) {
      expect(between(a, 3, 5)).toBeGreaterThanOrEqual(3);
      expect(between(a, 3, 5)).toBeLessThanOrEqual(5);
    }
    expect(['x', 'y']).toContain(pick(a, ['x', 'y']));
    expect(shuffle(a, [1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
  });
});
