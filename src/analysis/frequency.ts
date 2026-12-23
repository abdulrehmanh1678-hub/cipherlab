import { indexOf, lettersOnly } from '../crypto/alphabet.ts';
import { caesarDecrypt } from '../crypto/caesar.ts';
import { LETTER_FREQUENCY, TRIGRAMS, TRIGRAM_LEVELS, TRIGRAM_MAX, TRIGRAM_MIN } from './languageModel.ts';

export { LETTER_FREQUENCY, TRIGRAM_ENGLISH_MEAN } from './languageModel.ts';

const step = (TRIGRAM_MAX - TRIGRAM_MIN) / (TRIGRAM_LEVELS.length - 1);

/** Log10 probability of every trigram, indexed as a * 676 + b * 26 + c. */
export const TRIGRAM_LOG: Float64Array = Float64Array.from(
  TRIGRAMS,
  (char) => TRIGRAM_MIN + TRIGRAM_LEVELS.indexOf(char) * step,
);

export function letterCounts(text: string): number[] {
  const counts = Array<number>(26).fill(0);
  for (const letter of lettersOnly(text)) counts[indexOf(letter)]!++;
  return counts;
}

/**
 * Index of coincidence: the chance that two letters picked from the text match.
 * About 0.066 for English and 0.038 for evenly spread letters.
 */
export function indexOfCoincidence(text: string): number {
  const counts = letterCounts(text);
  const n = counts.reduce((a, b) => a + b, 0);
  return n < 2 ? 0 : counts.reduce((sum, c) => sum + c * (c - 1), 0) / (n * (n - 1));
}

/** Chi-squared distance from English letter frequencies. Lower means closer to English. */
export function chiSquared(text: string): number {
  const counts = letterCounts(text);
  const n = counts.reduce((a, b) => a + b, 0);
  if (!n) return Infinity;
  return counts.reduce((sum, count, i) => {
    const expected = n * LETTER_FREQUENCY[i]!;
    return sum + (count - expected) ** 2 / expected;
  }, 0);
}

/** Average log10 probability per trigram. Real English averages about -3.3; random letters score far lower. */
export function englishScore(text: string): number {
  const codes = Array.from(lettersOnly(text), indexOf);
  if (codes.length < 3) return TRIGRAM_MIN;
  let sum = 0;
  for (let i = 2; i < codes.length; i++) sum += TRIGRAM_LOG[(codes[i - 2]! * 26 + codes[i - 1]!) * 26 + codes[i]!]!;
  return sum / (codes.length - 2);
}

export interface ShiftGuess {
  shift: number;
  text: string;
  chi: number;
}

/** Every possible Caesar decryption, in shift order. */
export function allShifts(cipher: string): ShiftGuess[] {
  return Array.from({ length: 26 }, (_, shift) => {
    const text = caesarDecrypt(cipher, shift);
    return { shift, text, chi: chiSquared(text) };
  });
}

/** The shift whose decryption looks most like English. */
export function bestShift(cipher: string): ShiftGuess {
  return allShifts(cipher).reduce((best, guess) => (guess.chi < best.chi ? guess : best));
}
