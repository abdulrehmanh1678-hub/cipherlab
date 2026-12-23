/** Conversions between text, hex and byte arrays, plus XOR. */

export type Bytes = Uint8Array<ArrayBuffer>;

export const bytes = (values: ArrayLike<number>): Bytes => Uint8Array.from(values);

export function fromHex(hex: string): Bytes {
  const clean = hex.replace(/[\s:]/g, '');
  if (!/^[0-9a-f]*$/i.test(clean)) throw new Error('Hex uses only the digits 0 to 9 and the letters a to f.');
  if (clean.length % 2) throw new Error('Hex needs two digits for each byte, so an even number of digits.');
  return bytes((clean.match(/../g) ?? []).map((pair) => parseInt(pair, 16)));
}

export const hexByte = (value: number): string => value.toString(16).padStart(2, '0');

export const toHex = (data: ArrayLike<number>): string => Array.from(data, hexByte).join('');

export const toBits = (value: number, width = 8): string => value.toString(2).padStart(width, '0');

export const fromText = (text: string): Bytes => bytes(new TextEncoder().encode(text));

export const toText = (data: Uint8Array): string => new TextDecoder().decode(data);

/** Text with anything outside printable ASCII shown as a dot, like a hex viewer. */
export const toPrintable = (data: ArrayLike<number>): string =>
  Array.from(data, (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '·')).join('');

/** XORs two byte arrays up to the length of the shorter one. */
export function xor(a: Uint8Array, b: Uint8Array): Bytes {
  return bytes(a.subarray(0, Math.min(a.length, b.length)).map((value, i) => value ^ b[i]!));
}

export function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export function flipBit(data: Uint8Array, bit: number): Bytes {
  const out = bytes(data);
  out[bit >> 3]! ^= 0x80 >> (bit & 7);
  return out;
}

/** How many bits differ between two equal-length arrays. */
export function hammingDistance(a: Uint8Array, b: Uint8Array): number {
  let count = 0;
  for (let i = 0; i < a.length; i++) {
    for (let diff = a[i]! ^ b[i]!; diff; diff &= diff - 1) count++;
  }
  return count;
}
