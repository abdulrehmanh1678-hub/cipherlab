import { ALPHABET, indexOf, lettersOnly } from './alphabet.ts';

/** Builds a cipher alphabet from a keyword: the keyword's letters first, then the rest in order. */
export function keywordAlphabet(keyword: string): string {
  return [...new Set(lettersOnly(keyword) + ALPHABET)].join('');
}

export function isCipherAlphabet(key: string): boolean {
  return key.length === 26 && new Set(key).size === 26 && /^[A-Z]+$/.test(key);
}

/** Replaces each letter with the one in the same position of `key`. */
export function substitute(text: string, key: string): string {
  if (!isCipherAlphabet(key)) throw new Error('A substitution key must hold each letter A to Z once.');
  return swap(text, key);
}

export function unsubstitute(text: string, key: string): string {
  if (!isCipherAlphabet(key)) throw new Error('A substitution key must hold each letter A to Z once.');
  return swap(text, invertAlphabet(key));
}

/** The alphabet that undoes `key`. */
export function invertAlphabet(key: string): string {
  return [...ALPHABET].map((letter) => ALPHABET[key.indexOf(letter)]!).join('');
}

function swap(text: string, key: string): string {
  let out = '';
  for (const char of text) {
    const i = indexOf(char);
    if (i < 0) out += char;
    else out += char === char.toUpperCase() ? key[i]! : key[i]!.toLowerCase();
  }
  return out;
}
