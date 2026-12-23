/**
 * AES (FIPS 197) written out step by step so each stage can be shown on screen.
 *
 * For learning only. It uses lookup tables and data-dependent branches, so it leaks timing
 * information, and it has had no security review. Real code should call Web Crypto or a
 * maintained library.
 *
 * The state is 16 bytes in FIPS order: byte i sits at row i % 4, column i / 4.
 */
import { bytes, type Bytes } from './bytes.ts';

export type AesOp = 'input' | 'SubBytes' | 'ShiftRows' | 'MixColumns' | 'AddRoundKey';

export interface AesStep {
  round: number;
  op: AesOp;
  /** The state after this operation. */
  state: Bytes;
  /** Present on AddRoundKey steps. */
  roundKey?: Bytes;
}

/** Multiplies by x in GF(2^8), reducing with x^8 + x^4 + x^3 + x + 1. */
export function xtime(a: number): number {
  return ((a << 1) ^ (a & 0x80 ? 0x11b : 0)) & 0xff;
}

/** Multiplies two field elements by adding up the needed doublings. */
export function gmul(a: number, b: number): number {
  let product = 0;
  for (let doubled = a; b; b >>= 1, doubled = xtime(doubled)) if (b & 1) product ^= doubled;
  return product;
}

/** The S-box is computed from its definition: the field inverse, then an affine transform. */
function buildSbox(): Bytes {
  const box = new Uint8Array(256);
  for (let value = 0; value < 256; value++) {
    let inverse = 0;
    for (let candidate = 1; value && candidate < 256; candidate++) {
      if (gmul(value, candidate) === 1) {
        inverse = candidate;
        break;
      }
    }
    let out = 0x63;
    for (let turn = 0; turn < 5; turn++) out ^= ((inverse << turn) | (inverse >> (8 - turn))) & 0xff;
    box[value] = out;
  }
  return box;
}

export const SBOX = buildSbox();
export const INV_SBOX = bytes(Array.from({ length: 256 }, (_, value) => SBOX.indexOf(value)));

export const subBytes = (state: Uint8Array): Bytes => bytes(state.map((b) => SBOX[b]!));
export const invSubBytes = (state: Uint8Array): Bytes => bytes(state.map((b) => INV_SBOX[b]!));

/** Row r moves left by r places. */
export const shiftRows = (state: Uint8Array): Bytes =>
  bytes(state.map((_, i) => state[(i + 4 * (i % 4)) % 16]!));
export const invShiftRows = (state: Uint8Array): Bytes =>
  bytes(state.map((_, i) => state[(i + 16 - 4 * (i % 4)) % 16]!));

export const MIX = [2, 3, 1, 1] as const;
const INV_MIX = [14, 11, 13, 9] as const;

function mix(state: Uint8Array, row: readonly number[]): Bytes {
  return bytes(
    state.map((_, i) => {
      const [r, column] = [i % 4, i - (i % 4)];
      let sum = 0;
      for (let k = 0; k < 4; k++) sum ^= gmul(state[column + k]!, row[(k - r + 4) % 4]!);
      return sum;
    }),
  );
}

/** Each column is multiplied by a fixed matrix over GF(2^8). */
export const mixColumns = (state: Uint8Array): Bytes => mix(state, MIX);
export const invMixColumns = (state: Uint8Array): Bytes => mix(state, INV_MIX);

export const addRoundKey = (state: Uint8Array, key: Uint8Array): Bytes =>
  bytes(state.map((b, i) => b ^ key[i]!));

/** Expands a 16, 24 or 32 byte key into 11, 13 or 15 round keys. */
export function expandKey(key: Uint8Array): Bytes[] {
  if (![16, 24, 32].includes(key.length)) {
    throw new Error(`An AES key is 16, 24 or 32 bytes. This one is ${key.length}.`);
  }
  const nk = key.length / 4;
  const rounds = nk + 6;
  const words: number[][] = [];
  for (let i = 0; i < nk; i++) words.push([...key.subarray(4 * i, 4 * i + 4)]);
  let rcon = 1;
  for (let i = nk; i < 4 * (rounds + 1); i++) {
    let word = [...words[i - 1]!];
    if (i % nk === 0) {
      word = [...word.slice(1), word[0]!].map((b) => SBOX[b]!);
      word[0]! ^= rcon;
      rcon = xtime(rcon);
    } else if (nk > 6 && i % nk === 4) {
      word = word.map((b) => SBOX[b]!);
    }
    words.push(word.map((b, j) => b ^ words[i - nk]![j]!));
  }
  return Array.from({ length: rounds + 1 }, (_, r) => bytes(words.slice(4 * r, 4 * r + 4).flat()));
}

function checkBlock(block: Uint8Array): void {
  if (block.length !== 16) throw new Error(`An AES block is 16 bytes. This one is ${block.length}.`);
}

/** Encrypts one block and records the state after every operation. */
export function traceBlock(block: Uint8Array, key: Uint8Array): AesStep[] {
  checkBlock(block);
  const keys = expandKey(key);
  const last = keys.length - 1;
  const steps: AesStep[] = [{ round: 0, op: 'input', state: bytes(block) }];
  let state = addRoundKey(block, keys[0]!);
  steps.push({ round: 0, op: 'AddRoundKey', state, roundKey: keys[0]! });
  for (let round = 1; round <= last; round++) {
    steps.push({ round, op: 'SubBytes', state: (state = subBytes(state)) });
    steps.push({ round, op: 'ShiftRows', state: (state = shiftRows(state)) });
    if (round < last) steps.push({ round, op: 'MixColumns', state: (state = mixColumns(state)) });
    state = addRoundKey(state, keys[round]!);
    steps.push({ round, op: 'AddRoundKey', state, roundKey: keys[round]! });
  }
  return steps;
}

export interface BlockCipher {
  encrypt(block: Uint8Array): Bytes;
  decrypt(block: Uint8Array): Bytes;
}

/** AES with a fixed key, for the block modes. The key schedule runs once. */
export function aes(key: Uint8Array): BlockCipher {
  const keys = expandKey(key);
  const last = keys.length - 1;
  return {
    encrypt(block) {
      checkBlock(block);
      let state = addRoundKey(block, keys[0]!);
      for (let r = 1; r < last; r++) state = addRoundKey(mixColumns(shiftRows(subBytes(state))), keys[r]!);
      return addRoundKey(shiftRows(subBytes(state)), keys[last]!);
    },
    decrypt(block) {
      checkBlock(block);
      let state = invSubBytes(invShiftRows(addRoundKey(block, keys[last]!)));
      for (let r = last - 1; r > 0; r--) {
        state = invSubBytes(invShiftRows(invMixColumns(addRoundKey(state, keys[r]!))));
      }
      return addRoundKey(state, keys[0]!);
    },
  };
}
