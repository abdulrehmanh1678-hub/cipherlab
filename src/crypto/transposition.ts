import { lettersOnly } from './alphabet.ts';

/** The rail each position falls on as the message zigzags down and up. */
export function railPattern(length: number, rails: number): number[] {
  if (rails < 2) return Array<number>(length).fill(0);
  const cycle = 2 * (rails - 1);
  return Array.from({ length }, (_, i) => {
    const step = i % cycle;
    return step < rails ? step : cycle - step;
  });
}

/** Positions of the plaintext in the order they're read out, rail by rail. */
function railOrder(length: number, rails: number): number[] {
  const pattern = railPattern(length, rails);
  return Array.from({ length }, (_, i) => i).sort((a, b) => pattern[a]! - pattern[b]! || a - b);
}

export function railFenceEncrypt(text: string, rails: number): string {
  const letters = lettersOnly(text);
  return railOrder(letters.length, rails)
    .map((i) => letters[i])
    .join('');
}

export function railFenceDecrypt(cipher: string, rails: number): string {
  const letters = lettersOnly(cipher);
  const out: string[] = [];
  railOrder(letters.length, rails).forEach((to, from) => (out[to] = letters[from]!));
  return out.join('');
}

/** Order in which columns are read: alphabetical by key letter, left to right for repeats. */
export function columnOrder(key: string): number[] {
  const letters = lettersOnly(key);
  if (!letters) throw new Error('The key needs at least one letter.');
  return [...letters].map((_, i) => i).sort((a, b) => letters.charCodeAt(a) - letters.charCodeAt(b) || a - b);
}

/** Writes the message in rows under the key, then reads whole columns in key order. */
export function columnarEncrypt(text: string, key: string): string {
  const letters = lettersOnly(text);
  const order = columnOrder(key);
  return order.map((col) => [...letters].filter((_, i) => i % order.length === col).join('')).join('');
}

export function columnarDecrypt(cipher: string, key: string): string {
  const letters = lettersOnly(cipher);
  const order = columnOrder(key);
  const width = order.length;
  const out: string[] = [];
  let next = 0;
  for (const col of order) {
    for (let i = col; i < letters.length; i += width) out[i] = letters[next++]!;
  }
  return out.join('');
}
