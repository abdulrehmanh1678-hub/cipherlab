import { letterAt, lettersOnly } from '../crypto/alphabet.ts';
import { vigenereDecrypt } from '../crypto/vigenere.ts';
import { bestShift, englishScore, indexOfCoincidence } from './frequency.ts';

export interface Repeat {
  sequence: string;
  positions: number[];
  /** Gaps between neighbouring sightings. */
  distances: number[];
}

/** Kasiski examination: repeated sequences, which often come from the same plaintext under the same key letters. */
export function kasiski(cipher: string, length = 3): Repeat[] {
  const letters = lettersOnly(cipher);
  const seen = new Map<string, number[]>();
  for (let i = 0; i + length <= letters.length; i++) {
    const sequence = letters.slice(i, i + length);
    seen.set(sequence, [...(seen.get(sequence) ?? []), i]);
  }
  return [...seen]
    .filter(([, positions]) => positions.length > 1)
    .map(([sequence, positions]) => ({
      sequence,
      positions,
      distances: positions.slice(1).map((p, i) => p - positions[i]!),
    }))
    .sort((a, b) => b.positions.length - a.positions.length || a.positions[0]! - b.positions[0]!);
}

/** For each possible key length, how many of the repeat distances it divides. */
export function distanceFactors(repeats: Repeat[], max: number): { length: number; share: number }[] {
  const distances = repeats.flatMap((r) => r.distances);
  return Array.from({ length: max - 1 }, (_, i) => {
    const length = i + 2;
    const hits = distances.filter((d) => d % length === 0).length;
    return { length, share: distances.length ? hits / distances.length : 0 };
  });
}

/** Every `period`th letter, starting at `start`. */
export function column(cipher: string, period: number, start: number): string {
  return [...lettersOnly(cipher)].filter((_, i) => i % period === start).join('');
}

/** Average index of coincidence of the columns for key lengths 1 to max. */
export function coincidenceByLength(cipher: string, max: number): { length: number; ic: number }[] {
  return Array.from({ length: max }, (_, i) => {
    const length = i + 1;
    let sum = 0;
    for (let c = 0; c < length; c++) sum += indexOfCoincidence(column(cipher, length, c));
    return { length, ic: sum / length };
  });
}

/** Solves each column as its own Caesar cipher. */
export function keyForLength(cipher: string, length: number): string {
  return Array.from({ length }, (_, c) => letterAt(bestShift(column(cipher, length, c)).shift)).join('');
}

/** "LEMONLEMON" is really just "LEMON". */
export function shortestPeriod(key: string): string {
  for (let size = 1; size <= key.length / 2; size++) {
    if (key.length % size === 0 && key === key.slice(0, size).repeat(key.length / size)) return key.slice(0, size);
  }
  return key;
}

/** Tries every key length and keeps the one whose decryption reads most like English. */
export function breakVigenere(cipher: string, max = 12): { key: string; score: number } {
  let best = { key: 'A', score: -Infinity };
  for (let length = 1; length <= max; length++) {
    const key = shortestPeriod(keyForLength(cipher, length));
    const score = englishScore(vigenereDecrypt(lettersOnly(cipher), key));
    // A longer key must earn its extra letters, or it's fitting noise.
    if (score > best.score + 0.02) best = { key, score };
  }
  return best;
}
