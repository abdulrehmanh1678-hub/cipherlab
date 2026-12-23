import { mapLetters } from './alphabet.ts';

/** Moves every letter forward by `shift` places: E(x) = (x + k) mod 26. */
export function caesarEncrypt(text: string, shift: number): string {
  return mapLetters(text, (x) => x + shift);
}

/** Moves every letter back again: D(y) = (y - k) mod 26. */
export function caesarDecrypt(text: string, shift: number): string {
  return mapLetters(text, (y) => y - shift);
}
