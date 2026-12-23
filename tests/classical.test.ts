import { describe, expect, it } from 'vitest';
import { group, lettersOnly, mod } from '../src/crypto/alphabet.ts';
import { caesarDecrypt, caesarEncrypt } from '../src/crypto/caesar.ts';
import { playfairDecrypt, playfairEncrypt, playfairPairs, playfairSquare } from '../src/crypto/playfair.ts';
import { invertAlphabet, isCipherAlphabet, keywordAlphabet, substitute, unsubstitute } from '../src/crypto/substitution.ts';
import {
  columnarDecrypt,
  columnarEncrypt,
  columnOrder,
  railFenceDecrypt,
  railFenceEncrypt,
  railPattern,
} from '../src/crypto/transposition.ts';
import { vigenereDecrypt, vigenereEncrypt } from '../src/crypto/vigenere.ts';

describe('alphabet helpers', () => {
  it('takes a modulo that is never negative', () => {
    expect(mod(-3, 26)).toBe(23);
    expect(mod(29, 26)).toBe(3);
  });

  it('groups ciphertext in fives', () => {
    expect(group('ABCDEFGHIJKL')).toBe('ABCDE FGHIJ KL');
    expect(group('')).toBe('');
  });

  it('drops accents, digits and spaces rather than guessing', () => {
    expect(lettersOnly('a1 b-ç')).toBe('AB');
  });
});

describe('Caesar', () => {
  it('matches the classic shift-by-three example', () => {
    expect(caesarEncrypt('THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG', 23)).toBe(
      'QEB NRFZH YOLTK CLU GRJMP LSBO QEB IXWV ALD',
    );
  });

  it('keeps case, spaces and punctuation', () => {
    expect(caesarEncrypt('Hello, World!', 3)).toBe('Khoor, Zruog!');
  });

  it('undoes every shift, including negative and large ones', () => {
    for (const shift of [-30, -1, 0, 1, 13, 25, 26, 700]) {
      expect(caesarDecrypt(caesarEncrypt('Attack at dawn', shift), shift)).toBe('Attack at dawn');
    }
  });
});

describe('substitution', () => {
  it('builds the ZEBRAS keyword alphabet', () => {
    const key = keywordAlphabet('zebras');
    expect(key).toBe('ZEBRASCDFGHIJKLMNOPQTUVWXY');
    expect(substitute('flee at once. we are discovered!', key)).toBe('siaa zq lkba. va zoa rfpbluaoar!');
  });

  it('round-trips and inverts', () => {
    const key = keywordAlphabet('CRYPTOGRAPHY');
    expect(isCipherAlphabet(key)).toBe(true);
    expect(unsubstitute(substitute('Meet me at Noon', key), key)).toBe('Meet me at Noon');
    expect(invertAlphabet(invertAlphabet(key))).toBe(key);
  });

  it('refuses keys that are not a full alphabet', () => {
    expect(() => substitute('A', 'ABC')).toThrow(/each letter/);
    expect(() => unsubstitute('A', 'A'.repeat(26))).toThrow(/each letter/);
  });
});

describe('Vigenère', () => {
  it('matches ATTACKATDAWN with LEMON', () => {
    expect(vigenereEncrypt('ATTACKATDAWN', 'LEMON')).toBe('LXFOPVEFRNHR');
    expect(vigenereDecrypt('LXFOPVEFRNHR', 'LEMON')).toBe('ATTACKATDAWN');
  });

  it('does not spend key letters on spaces', () => {
    expect(vigenereEncrypt('attack at dawn', 'lemon')).toBe('lxfopv ef rnhr');
  });

  it('needs a key with a letter in it', () => {
    expect(() => vigenereEncrypt('A', '123')).toThrow(/at least one letter/);
  });
});

describe('Playfair', () => {
  const key = 'playfair example';

  it('builds the well-known example square', () => {
    expect(playfairSquare(key)).toBe('PLAYFIREXMBCDGHKNOQSTUVWZ');
  });

  it('encrypts "hide the gold in the tree stump"', () => {
    const pairs = playfairEncrypt('hide the gold in the tree stump', key);
    expect(pairs.map((p) => p.output).join('')).toBe('BMODZBXDNABEKUDMUIXMMOUVIF');
    expect(pairs[0]).toEqual({ input: 'HI', output: 'BM', rule: 'rectangle' });
    expect(pairs[1]!.rule).toBe('column');
    expect(pairs.at(-4)!).toEqual({ input: 'EX', output: 'XM', rule: 'row' });
  });

  it('decrypts back to the padded pairs', () => {
    const pairs = playfairDecrypt('BMODZBXDNABEKUDMUIXMMOUVIF', key);
    expect(pairs.map((p) => p.output).join('')).toBe('HIDETHEGOLDINTHETREXESTUMP');
  });

  it('splits doubles and pads odd messages, with Q when the letter is X', () => {
    expect(playfairPairs('balloon')).toEqual(['BA', 'LX', 'LO', 'ON']);
    expect(playfairPairs('xx')).toEqual(['XQ', 'XQ']);
    expect(playfairPairs('jam')).toEqual(['IA', 'MX']);
  });

  it('rejects ciphertext that Playfair could never make', () => {
    expect(() => playfairDecrypt('ABC', key)).toThrow(/even/);
    expect(() => playfairDecrypt('AABC', key)).toThrow(/never repeats/);
  });
});

describe('transposition', () => {
  const message = 'WE ARE DISCOVERED. FLEE AT ONCE';

  it('writes the three-rail fence', () => {
    expect(railPattern(9, 3)).toEqual([0, 1, 2, 1, 0, 1, 2, 1, 0]);
    expect(railFenceEncrypt(message, 3)).toBe('WECRLTEERDSOEEFEAOCAIVDEN');
  });

  it('writes the ZEBRAS columnar example', () => {
    expect(columnOrder('ZEBRAS')).toEqual([4, 2, 1, 3, 5, 0]);
    expect(columnarEncrypt(message, 'ZEBRAS')).toBe('EVLNACDTESEAROFODEECWIREE');
  });

  it('reads repeated key letters from left to right', () => {
    expect(columnOrder('BAB')).toEqual([1, 0, 2]);
  });

  it('round-trips at every length and size', () => {
    const letters = lettersOnly(message);
    for (let n = 0; n <= letters.length; n++) {
      const part = letters.slice(0, n);
      for (let rails = 1; rails <= 8; rails++) expect(railFenceDecrypt(railFenceEncrypt(part, rails), rails)).toBe(part);
      for (const key of ['A', 'KEY', 'ZEBRAS', 'BANANA']) expect(columnarDecrypt(columnarEncrypt(part, key), key)).toBe(part);
    }
  });

  it('needs a key with a letter in it', () => {
    expect(() => columnOrder('42')).toThrow(/at least one letter/);
  });
});
