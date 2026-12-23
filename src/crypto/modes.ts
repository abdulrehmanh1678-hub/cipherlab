/** Block cipher modes from NIST SP 800-38A, and PKCS#7 padding. For learning only. */
import { aes } from './aes.ts';
import { bytes, xor, type Bytes } from './bytes.ts';

export type Mode = 'ECB' | 'CBC' | 'CTR';
export const MODES: readonly Mode[] = ['ECB', 'CBC', 'CTR'];
export const BLOCK = 16;

/** Adds 1 to 16 bytes, each holding the number of bytes added. */
export function pad(data: Uint8Array): Bytes {
  const count = BLOCK - (data.length % BLOCK);
  const out = new Uint8Array(data.length + count).fill(count);
  out.set(data);
  return out;
}

export function unpad(data: Uint8Array): Bytes {
  const count = data.at(-1) ?? 0;
  const valid = count >= 1 && count <= BLOCK && count <= data.length && data.subarray(-count).every((b) => b === count);
  if (!valid || data.length % BLOCK) throw new Error('The padding is not valid, so the key or the data is wrong.');
  return bytes(data.subarray(0, -count));
}

/** Treats the 16 bytes as one big number and adds one. */
export function incrementCounter(counter: Uint8Array): Bytes {
  const out = bytes(counter);
  for (let i = out.length - 1; i >= 0; i--) {
    out[i]!++;
    if (out[i] !== 0) break;
  }
  return out;
}

function run(
  data: Uint8Array,
  iv: Uint8Array,
  mode: Mode,
  step: (block: Uint8Array, chain: Uint8Array) => { out: Uint8Array; chain: Uint8Array },
): Bytes {
  if (mode !== 'CTR' && data.length % BLOCK) throw new Error(`${mode} needs whole 16-byte blocks. Pad the data first.`);
  if (mode !== 'ECB' && iv.length !== BLOCK) throw new Error('The IV or starting counter must be 16 bytes.');
  const out = new Uint8Array(data.length);
  let chain = iv;
  for (let i = 0; i < data.length; i += BLOCK) {
    const result = step(data.subarray(i, i + BLOCK), chain);
    out.set(result.out, i);
    chain = result.chain;
  }
  return out;
}

/** Encrypts without padding, so ECB and CBC need whole blocks. The IV is ignored in ECB. */
export function encryptMode(mode: Mode, data: Uint8Array, key: Uint8Array, iv: Uint8Array = new Uint8Array(BLOCK)): Bytes {
  const cipher = aes(key);
  return run(data, iv, mode, (block, chain) => {
    if (mode === 'CTR') return { out: xor(block, cipher.encrypt(chain)), chain: incrementCounter(chain) };
    const out = cipher.encrypt(mode === 'CBC' ? xor(block, chain) : block);
    return { out, chain: out };
  });
}

export function decryptMode(mode: Mode, data: Uint8Array, key: Uint8Array, iv: Uint8Array = new Uint8Array(BLOCK)): Bytes {
  if (mode === 'CTR') return encryptMode('CTR', data, key, iv);
  const cipher = aes(key);
  return run(data, iv, mode, (block, chain) => {
    const plain = cipher.decrypt(block);
    return { out: mode === 'CBC' ? xor(plain, chain) : plain, chain: block };
  });
}
