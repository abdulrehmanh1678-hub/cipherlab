import { indexOf, lettersOnly, mapLetters } from './alphabet.ts';

function shifts(key: string): number[] {
  const letters = lettersOnly(key);
  if (!letters) throw new Error('The key needs at least one letter.');
  return [...letters].map(indexOf);
}

/** A Caesar shift per letter, taken from the key in turn: C[i] = P[i] + K[i mod m]. */
export function vigenereEncrypt(text: string, key: string): string {
  const k = shifts(key);
  return mapLetters(text, (x, i) => x + k[i % k.length]!);
}

export function vigenereDecrypt(text: string, key: string): string {
  const k = shifts(key);
  return mapLetters(text, (y, i) => y - k[i % k.length]!);
}
