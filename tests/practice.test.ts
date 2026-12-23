import { describe, expect, it } from 'vitest';
import { seeded } from '../src/analysis/random.ts';
import { INV_SBOX } from '../src/crypto/aes.ts';
import { caesarDecrypt } from '../src/crypto/caesar.ts';
import { columnarDecrypt, railFenceDecrypt } from '../src/crypto/transposition.ts';
import { vigenereDecrypt } from '../src/crypto/vigenere.ts';
import { isCorrect, KINDS, makeQuestion, makeSheet, TOPICS, type Question } from '../src/practice/questions.ts';

const random = seeded(2024);
const many = (kind: string, count = 40) => Array.from({ length: count }, () => makeQuestion(random, undefined, kind));
const numbers = (text: string) => (text.match(/\d+/g) ?? []).map(BigInt);
const caps = (text: string) => text.match(/\b[A-Z]{3,}\b/g)!;

/** Checks each answer a second way, from the wording of the question alone. */
const verify: Record<string, (q: Question) => boolean> = {
  'Caesar encryption': (q) => caesarDecrypt(q.answer, Number(numbers(q.prompt)[0])) === caps(q.prompt)[0],
  'Caesar key from one letter': (q) => {
    const top = q.prompt.match(/is ([A-Z])\./)![1]!;
    return caesarDecrypt(top, Number(q.answer)) === 'E';
  },
  'Vigenère encryption': (q) => vigenereDecrypt(q.answer, caps(q.prompt)[1]!) === caps(q.prompt)[0],
  'Playfair pair': (q) => /^[A-Z]{2}$/.test(q.answer) && q.answer[0] !== q.answer[1],
  'Rail fence': (q) => railFenceDecrypt(q.answer, Number(numbers(q.prompt)[0])) === caps(q.prompt)[0],
  'Columnar transposition': (q) => columnarDecrypt(q.answer, caps(q.prompt)[1]!) === caps(q.prompt)[0],
  'Size of a key space': (q) => 26n ** numbers(q.prompt)[0]! === BigInt(q.answer),
  XOR: (q) => {
    const [a, b] = q.prompt.match(/0x../g)!.map(Number) as [number, number];
    return (parseInt(q.answer, 16) ^ a) === b;
  },
  'One-time pad reuse': (q) => {
    const [c1, c2, p1] = q.prompt.match(/0x../g)!.map(Number) as [number, number, number];
    return String.fromCharCode(c2 ^ c1 ^ p1) === q.answer;
  },
  ShiftRows: (q) => q.answer.split(' ').sort().join() === q.given!.split(' ').sort().join(),
  'Multiplying in GF(2^8)': (q) => {
    const [by, value] = q.prompt.match(/is (\d) × 0x(..)/)!.slice(1).map((v, i) => parseInt(v, i ? 16 : 10)) as [number, number];
    // Schoolbook polynomial product, then long division by 0x11b.
    let product = 0;
    for (let i = 0; i < 2; i++) if ((by >> i) & 1) product ^= value << i;
    if (product & 0x100) product ^= 0x11b;
    return product === parseInt(q.answer, 16);
  },
  'Damage from one bit': (q) => {
    if (q.prompt.includes('ECB')) return q.answer.startsWith('All of block');
    if (q.prompt.includes('CBC')) return q.answer.includes('one bit flips in block');
    return q.answer.startsWith('Only one bit');
  },
  'PKCS#7 padding': (q) => {
    const added = parseInt(q.answer, 16);
    return added >= 1 && added <= 16 && (Number(numbers(q.prompt)[0]) + added) % 16 === 0;
  },
  'S-box lookup': (q) => INV_SBOX[parseInt(q.answer, 16)] === Number(q.prompt.match(/0x../)![0]),
  'Modular inverse': (q) => {
    const [a, n] = numbers(q.prompt) as [bigint, bigint];
    return (a * BigInt(q.answer)) % n === 1n && a > 1n;
  },
  'Modular power': (q) => {
    const [b, e, n] = numbers(q.prompt) as [bigint, bigint, bigint];
    return b ** e % n === BigInt(q.answer);
  },
  'RSA private key': (q) => {
    const [p, r, e] = numbers(q.prompt) as [bigint, bigint, bigint];
    return (e * BigInt(q.answer)) % ((p - 1n) * (r - 1n)) === 1n;
  },
  'RSA encryption': (q) => {
    const [m, n, e] = numbers(q.prompt) as [bigint, bigint, bigint];
    return m ** e % n === BigInt(q.answer);
  },
  'Breaking RSA': (q) => {
    const [n] = numbers(q.prompt) as [bigint];
    let coprime = 0n;
    const gcd = (a: bigint, b: bigint): bigint => (b ? gcd(b, a % b) : a);
    for (let i = 1n; i < n; i++) if (gcd(i, n) === 1n) coprime++;
    return coprime === BigInt(q.answer);
  },
  'Diffie-Hellman secret': (q) => {
    const [p, , a, b] = numbers(q.prompt) as [bigint, bigint, bigint, bigint];
    return b ** a % p === BigInt(q.answer);
  },
  'Birthday bound': (q) => numbers(q.prompt)[0] === 2n * BigInt(q.answer),
  'Avalanche effect': (q) => numbers(q.prompt)[0] === 2n * BigInt(q.answer),
  'SHA-256 blocks': (q) => {
    const length = Number(q.prompt.match(/a (\d+)-byte/)![1]);
    const room = Number(q.answer) * 64 - length;
    return room >= 9 && room < 73;
  },
  'Which property broke': (q) => q.steps[0]!.toLowerCase().includes(`what failed is ${q.answer.toLowerCase()}.`),
};

describe('practice questions', () => {
  it('has an independent check for every kind', () => {
    expect(Object.keys(verify).sort()).toEqual(KINDS.map((k) => k.kind).sort());
  });

  it.each(KINDS.map((k) => k.kind))('%s: right answers, worked steps, no broken text', (kind) => {
    for (const q of many(kind)) {
      expect(verify[kind]!(q), `${q.prompt} → ${q.answer}`).toBe(true);
      expect(q.steps.length).toBeGreaterThan(0);
      expect([q.prompt, q.given ?? '', q.answer, ...q.steps].join(' ')).not.toMatch(/undefined|NaN|null|object/);
      expect(isCorrect(q, q.answer)).toBe(true);
      if (q.choices) {
        expect(q.choices).toContain(q.answer);
        expect(new Set(q.choices).size).toBe(q.choices.length);
      }
    }
  });

  it('is forgiving about how an answer is typed', () => {
    const q = { ...many('XOR', 1)[0]!, answer: '4f' };
    expect(isCorrect(q, ' 0x4F ')).toBe(true);
    expect(isCorrect(q, '')).toBe(false);
    expect(isCorrect(q, '4e')).toBe(false);
    expect(isCorrect({ ...q, answer: '17576' }, '17,576')).toBe(true);
  });

  it('keeps to the topics asked for', () => {
    for (const { id } of TOPICS) for (let i = 0; i < 20; i++) expect(makeQuestion(random, [id]).topic).toBe(id);
    expect(() => makeQuestion(random, [])).toThrow(/at least one topic/);
  });

  it('makes the same worksheet from the same number', () => {
    expect(makeSheet(42, 12)).toEqual(makeSheet(42, 12));
    expect(makeSheet(42, 12)).not.toEqual(makeSheet(43, 12));
    expect(new Set(makeSheet(1, KINDS.length).map((q) => q.kind)).size).toBe(KINDS.length);
    expect(makeSheet(1, 9, ['hashing'])).toHaveLength(9);
    expect(() => makeSheet(1, 5, [])).toThrow(/at least one topic/);
  });
});
