/** Shared helpers for ciphers that work on the letters A to Z. */

export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Position of a letter, A = 0 to Z = 25. Returns -1 for anything else. */
export function indexOf(letter: string): number {
  const code = letter.toUpperCase().charCodeAt(0) - 65;
  return letter.length === 1 && code >= 0 && code < 26 ? code : -1;
}

export function letterAt(index: number): string {
  return ALPHABET[mod(index, 26)]!;
}

/** Mathematical modulo: the result is never negative, unlike JavaScript's %. */
export function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

/** Upper-case letters only, with everything else dropped. */
export function lettersOnly(text: string): string {
  return text.toUpperCase().replace(/[^A-Z]/g, '');
}

/** Applies fn to each letter's index and keeps case, spaces and punctuation as they are. */
export function mapLetters(text: string, fn: (index: number, nth: number) => number): string {
  let nth = 0;
  let out = '';
  for (const char of text) {
    const index = indexOf(char);
    if (index < 0) {
      out += char;
      continue;
    }
    const mapped = letterAt(fn(index, nth++));
    out += char === char.toUpperCase() ? mapped : mapped.toLowerCase();
  }
  return out;
}

/** Breaks a string into groups, the way cipher clerks write ciphertext: "ABCDE FGHIJ". */
export function group(text: string, size = 5): string {
  return text.match(new RegExp(`.{1,${size}}`, 'g'))?.join(' ') ?? '';
}
