import { ALPHABET, lettersOnly } from './alphabet.ts';

export type PlayfairRule = 'row' | 'column' | 'rectangle';

export interface PlayfairPair {
  input: string;
  output: string;
  rule: PlayfairRule;
}

const clean = (text: string) => lettersOnly(text).replace(/J/g, 'I');

/** The 25 letters of the 5x5 square, row by row. I and J share a cell. */
export function playfairSquare(key: string): string {
  return [...new Set(clean(key) + ALPHABET.replace('J', ''))].join('');
}

/**
 * Splits a message into pairs. A double letter gets an X between (Q when the letter is X itself),
 * and an odd message is padded the same way.
 */
export function playfairPairs(text: string): string[] {
  const letters = clean(text);
  const pairs: string[] = [];
  for (let i = 0; i < letters.length; ) {
    const a = letters[i]!;
    const b = letters[i + 1];
    const filler = a === 'X' ? 'Q' : 'X';
    if (b === undefined || a === b) {
      pairs.push(a + filler);
      i += 1;
    } else {
      pairs.push(a + b);
      i += 2;
    }
  }
  return pairs;
}

function transform(pair: string, square: string, step: 1 | -1): PlayfairPair {
  const [a, b] = [square.indexOf(pair[0]!), square.indexOf(pair[1]!)];
  const [ra, ca, rb, cb] = [Math.floor(a / 5), a % 5, Math.floor(b / 5), b % 5];
  const at = (r: number, c: number) => square[((r + 5) % 5) * 5 + ((c + 5) % 5)]!;
  if (ra === rb) return { input: pair, output: at(ra, ca + step) + at(rb, cb + step), rule: 'row' };
  if (ca === cb) return { input: pair, output: at(ra + step, ca) + at(rb + step, cb), rule: 'column' };
  return { input: pair, output: at(ra, cb) + at(rb, ca), rule: 'rectangle' };
}

export function playfairEncrypt(text: string, key: string): PlayfairPair[] {
  const square = playfairSquare(key);
  return playfairPairs(text).map((pair) => transform(pair, square, 1));
}

export function playfairDecrypt(cipher: string, key: string): PlayfairPair[] {
  const letters = clean(cipher);
  if (letters.length % 2) throw new Error('Playfair ciphertext always has an even number of letters.');
  const square = playfairSquare(key);
  return (letters.match(/../g) ?? []).map((pair) => {
    if (pair[0] === pair[1]) throw new Error(`${pair} can't be Playfair ciphertext: a pair never repeats a letter.`);
    return transform(pair, square, -1);
  });
}
