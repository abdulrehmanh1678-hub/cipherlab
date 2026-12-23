import { createCipheriv, createDecipheriv } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  aes,
  expandKey,
  gmul,
  INV_SBOX,
  invMixColumns,
  invShiftRows,
  invSubBytes,
  mixColumns,
  SBOX,
  shiftRows,
  subBytes,
  traceBlock,
  xtime,
} from '../src/crypto/aes.ts';
import { bytes, fromHex, toHex, type Bytes } from '../src/crypto/bytes.ts';
import { decryptMode, encryptMode, incrementCounter, pad, unpad, type Mode } from '../src/crypto/modes.ts';
import { seeded } from '../src/analysis/random.ts';

const random = seeded(197);
const randomBytes = (n: number): Bytes => bytes(Array.from({ length: n }, () => Math.floor(random() * 256)));

describe('AES building blocks (FIPS 197)', () => {
  it('multiplies in GF(2^8) as in section 4.2: {57} x {13} = {fe}', () => {
    expect(xtime(0x57)).toBe(0xae);
    expect(gmul(0x57, 0x83)).toBe(0xc1);
    expect(gmul(0x57, 0x13)).toBe(0xfe);
  });

  it('computes the published S-box', () => {
    expect(toHex(SBOX.subarray(0, 16))).toBe('637c777bf26b6fc53001672bfed7ab76');
    expect(SBOX[0x53]).toBe(0xed);
    expect(toHex(SBOX.subarray(240))).toBe('8ca1890dbfe6426841992d0fb054bb16');
    expect(new Set(SBOX).size).toBe(256);
    expect(INV_SBOX[0xed]).toBe(0x53);
  });

  it('expands the Appendix A.1 key', () => {
    const keys = expandKey(fromHex('2b7e151628aed2a6abf7158809cf4f3c')).map(toHex);
    expect(keys).toHaveLength(11);
    expect(keys[1]).toBe('a0fafe1788542cb123a339392a6c7605');
    expect(keys[10]).toBe('d014f9a8c9ee2589e13f0cc8b6630ca6');
  });

  it('uses 12 rounds for a 192-bit key and 14 for a 256-bit key', () => {
    expect(expandKey(new Uint8Array(24))).toHaveLength(13);
    expect(expandKey(new Uint8Array(32))).toHaveLength(15);
    expect(() => expandKey(new Uint8Array(17))).toThrow(/16, 24 or 32/);
  });

  it('has inverses for every step', () => {
    const state = randomBytes(16);
    expect(invSubBytes(subBytes(state))).toEqual(state);
    expect(invShiftRows(shiftRows(state))).toEqual(state);
    expect(invMixColumns(mixColumns(state))).toEqual(state);
  });
});

describe('AES blocks (FIPS 197 Appendices B and C)', () => {
  const plain = '00112233445566778899aabbccddeeff';
  const cases = [
    ['Appendix B', '2b7e151628aed2a6abf7158809cf4f3c', '3243f6a8885a308d313198a2e0370734', '3925841d02dc09fbdc118597196a0b32'],
    ['C.1 AES-128', '000102030405060708090a0b0c0d0e0f', plain, '69c4e0d86a7b0430d8cdb78070b4c55a'],
    ['C.2 AES-192', '000102030405060708090a0b0c0d0e0f1011121314151617', plain, 'dda97ca4864cdfe06eaf70a0ec0d7191'],
    [
      'C.3 AES-256',
      '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f',
      plain,
      '8ea2b7ca516745bfeafc49904b496089',
    ],
  ] as const;

  it.each(cases)('%s', (_, key, input, output) => {
    const cipher = aes(fromHex(key));
    expect(toHex(cipher.encrypt(fromHex(input)))).toBe(output);
    expect(toHex(cipher.decrypt(fromHex(output)))).toBe(input);
    expect(toHex(traceBlock(fromHex(input), fromHex(key)).at(-1)!.state)).toBe(output);
  });

  it('matches the round 1 states printed in Appendix C.1', () => {
    const steps = traceBlock(fromHex(plain), fromHex('000102030405060708090a0b0c0d0e0f'));
    expect(steps.slice(1, 6).map((s) => [s.op, toHex(s.state)])).toEqual([
      ['AddRoundKey', '00102030405060708090a0b0c0d0e0f0'],
      ['SubBytes', '63cab7040953d051cd60e0e7ba70e18c'],
      ['ShiftRows', '6353e08c0960e104cd70b751bacad0e7'],
      ['MixColumns', '5f72641557f5bc92f7be3b291db9f91a'],
      ['AddRoundKey', '89d810e8855ace682d1843d8cb128fe4'],
    ]);
    expect(toHex(steps[5]!.roundKey!)).toBe('d6aa74fdd2af72fadaa678f1d6ab76fe');
    // 1 input + 1 key step + 9 full rounds of 4 + a last round without MixColumns
    expect(steps).toHaveLength(2 + 9 * 4 + 3);
  });

  it('refuses blocks of the wrong size', () => {
    expect(() => traceBlock(new Uint8Array(15), new Uint8Array(16))).toThrow(/16 bytes/);
    expect(() => aes(new Uint8Array(16)).encrypt(new Uint8Array(17))).toThrow(/16 bytes/);
    expect(() => aes(new Uint8Array(16)).decrypt(new Uint8Array(1))).toThrow(/16 bytes/);
  });
});

describe('block modes (NIST SP 800-38A Appendix F)', () => {
  const key = fromHex('2b7e151628aed2a6abf7158809cf4f3c');
  const plain = fromHex(
    '6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e51' +
      '30c81c46a35ce411e5fbc1191a0a52eff69f2445df4f9b17ad2b417be66c3710',
  );
  const iv = fromHex('000102030405060708090a0b0c0d0e0f');
  const counter = fromHex('f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff');
  const cases: [Mode, Bytes, string][] = [
    [
      'ECB',
      iv,
      '3ad77bb40d7a3660a89ecaf32466ef97f5d3d58503b9699de785895a96fdbaaf' +
        '43b1cd7f598ece23881b00e3ed0306887b0c785e27e8ad3f8223207104725dd4',
    ],
    [
      'CBC',
      iv,
      '7649abac8119b246cee98e9b12e9197d5086cb9b507219ee95db113a917678b2' +
        '73bed6b8e3c1743b7116e69e222295163ff1caa1681fac09120eca307586e1a7',
    ],
    [
      'CTR',
      counter,
      '874d6191b620e3261bef6864990db6ce9806f66b7970fdff8617187bb9fffdff' +
        '5ae4df3edbd5d35e5b4f09020db03eab1e031dda2fbe03d1792170a0f3009cee',
    ],
  ];

  it.each(cases)('%s with AES-128', (mode, start, expected) => {
    expect(toHex(encryptMode(mode, plain, key, start))).toBe(expected);
    expect(decryptMode(mode, fromHex(expected), key, start)).toEqual(plain);
  });

  it('agrees with OpenSSL on 270 random messages', () => {
    for (const size of [16, 24, 32]) {
      for (const mode of ['ECB', 'CBC', 'CTR'] as const) {
        for (let i = 0; i < 30; i++) {
          const [k, v, data] = [randomBytes(size), randomBytes(16), randomBytes(Math.floor(random() * 80))];
          const name = `aes-${size * 8}-${mode.toLowerCase()}`;
          const cipher = createCipheriv(name, k, mode === 'ECB' ? null : v);
          const expected = Buffer.concat([cipher.update(data), cipher.final()]).toString('hex');
          const ours = encryptMode(mode, mode === 'CTR' ? data : pad(data), k, v);
          expect(toHex(ours)).toBe(expected);

          const decipher = createDecipheriv(name, k, mode === 'ECB' ? null : v);
          const back = Buffer.concat([decipher.update(ours), decipher.final()]).toString('hex');
          const mine = decryptMode(mode, ours, k, v);
          expect(toHex(mode === 'CTR' ? mine : unpad(mine))).toBe(back);
        }
      }
    }
  });

  it('carries the counter across bytes and wraps around', () => {
    expect(toHex(incrementCounter(fromHex('00ff')))).toBe('0100');
    expect(toHex(incrementCounter(fromHex('ffff')))).toBe('0000');
  });

  it('pads with PKCS#7, adding a whole block when the data already fits', () => {
    expect(toHex(pad(fromHex('aabb')))).toBe('aabb' + '0e'.repeat(14));
    expect(pad(new Uint8Array(16))).toHaveLength(32);
    expect(() => unpad(new Uint8Array(16))).toThrow(/padding/);
    expect(() => unpad(fromHex('00'.repeat(14) + '0302'))).toThrow(/padding/);
    expect(() => unpad(new Uint8Array(0))).toThrow(/padding/);
  });

  it('explains what is missing', () => {
    expect(() => encryptMode('CBC', new Uint8Array(5), key, iv)).toThrow(/whole 16-byte blocks/);
    expect(() => encryptMode('CTR', new Uint8Array(5), key, new Uint8Array(3))).toThrow(/16 bytes/);
  });
});
