import { createHash, createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { expectedTries, findCollision, shortHash } from '../src/analysis/collisions.ts';
import { seeded } from '../src/analysis/random.ts';
import { bytes, flipBit, fromHex, fromText, hammingDistance, toBits, toHex, toPrintable, toText } from '../src/crypto/bytes.ts';
import { H0, hmacSha256, K, sha256, sha256Pad, traceSha256 } from '../src/crypto/sha256.ts';

const hash = (text: string) => toHex(sha256(fromText(text)));

describe('SHA-256 (FIPS 180-4)', () => {
  it('derives the published constants from prime roots', () => {
    expect(H0[0]!.toString(16)).toBe('6a09e667');
    expect(H0[7]!.toString(16)).toBe('5be0cd19');
    expect(K[0]!.toString(16)).toBe('428a2f98');
    expect(K[63]!.toString(16)).toBe('c67178f2');
    expect(K).toHaveLength(64);
  });

  it.each([
    ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
    [
      'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    ],
  ])('hashes %j', (text, expected) => expect(hash(text)).toBe(expected));

  it('hashes a million letter a', () => {
    expect(hash('a'.repeat(1e6))).toBe('cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
  });

  it('agrees with OpenSSL at every length from 0 to 200 bytes', () => {
    const random = seeded(256);
    for (let n = 0; n <= 200; n++) {
      const data = bytes(Array.from({ length: n }, () => Math.floor(random() * 256)));
      expect(toHex(sha256(data))).toBe(createHash('sha256').update(data).digest('hex'));
    }
  });

  it('pads to whole 64-byte blocks that end in the bit length', () => {
    for (const [n, size] of [[0, 64], [55, 64], [56, 128], [64, 128], [119, 128], [120, 192]] as const) {
      const padded = sha256Pad(new Uint8Array(n));
      expect(padded).toHaveLength(size);
      expect(padded[n]).toBe(0x80);
      expect(Number('0x' + toHex(padded.subarray(-8)))).toBe(n * 8);
    }
  });

  it('records 64 rounds, which add up to the digest', () => {
    const trace = traceSha256(fromText('abc'));
    expect(trace.rounds).toHaveLength(65);
    expect(trace.schedule).toHaveLength(64);
    // First round of the FIPS "abc" example.
    expect(trace.rounds[1]!.map((v) => v.toString(16).padStart(8, '0'))).toEqual([
      '5d6aebcd', '6a09e667', 'bb67ae85', '3c6ef372', 'fa2a4622', '510e527f', '9b05688c', '1f83d9ab',
    ]);
    const last = trace.rounds[64]!.map((v, i) => ((v + H0[i]!) >>> 0).toString(16).padStart(8, '0')).join('');
    expect(last).toBe(toHex(trace.digest));
  });
});

describe('HMAC-SHA256 (RFC 4231)', () => {
  const tag = (key: string, data: string) => toHex(hmacSha256(fromHex(key), fromHex(data)).tag);

  it('test case 1', () => {
    expect(tag('0b'.repeat(20), toHex(fromText('Hi There')))).toBe(
      'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7',
    );
  });

  it('test case 2, with a key shorter than the hash', () => {
    expect(tag(toHex(fromText('Jefe')), toHex(fromText('what do ya want for nothing?')))).toBe(
      '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
    );
  });

  it('test case 6, with a key longer than a block', () => {
    expect(tag('aa'.repeat(131), toHex(fromText('Test Using Larger Than Block-Size Key - Hash Key First')))).toBe(
      '60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54',
    );
  });

  it('agrees with OpenSSL', () => {
    for (let n = 0; n < 130; n += 7) {
      const key = new Uint8Array(n).fill(n);
      expect(toHex(hmacSha256(key, fromText('message')).tag)).toBe(
        createHmac('sha256', key).update('message').digest('hex'),
      );
    }
  });
});

describe('shortened hashes', () => {
  it('finds two messages with the same 16-bit hash', () => {
    const found = findCollision(16, 'invoice-')!;
    expect(found.first).not.toBe(found.second);
    expect(shortHash(found.first, 16)).toBe(shortHash(found.second, 16));
    expect(createHash('sha256').update(found.second).digest('hex').slice(0, 4)).toBe(found.hash);
  });

  it('takes about 1.25 times the square root of the space on average', () => {
    expect(expectedTries(16)).toBe(321);
    const runs = Array.from({ length: 60 }, (_, i) => findCollision(12, `run${i}-`)!.tries);
    const mean = runs.reduce((a, b) => a + b, 0) / runs.length;
    expect(mean).toBeGreaterThan(expectedTries(12) * 0.75);
    expect(mean).toBeLessThan(expectedTries(12) * 1.25);
  });

  it('gives up at the limit', () => expect(findCollision(32, 'x', 10)).toBeNull());
});

describe('byte helpers', () => {
  it('reads hex with spaces and refuses bad hex', () => {
    expect(toHex(fromHex('de ad\nBE:EF'))).toBe('deadbeef');
    expect(() => fromHex('xyz1')).toThrow(/0 to 9/);
    expect(() => fromHex('abc')).toThrow(/even number/);
  });

  it('counts and flips bits', () => {
    const data = new Uint8Array(4);
    expect(toHex(flipBit(data, 0))).toBe('80000000');
    expect(toHex(flipBit(data, 31))).toBe('00000001');
    expect(hammingDistance(fromHex('ff00'), fromHex('0f01'))).toBe(5);
    expect(toBits(5)).toBe('00000101');
  });

  it('shows unprintable bytes as dots', () => {
    expect(toPrintable(fromHex('41000a7f'))).toBe('A···');
    expect(toText(fromText('héllo'))).toBe('héllo');
  });
});
