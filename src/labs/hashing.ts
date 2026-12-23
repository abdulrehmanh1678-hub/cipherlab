import { expectedTries, findCollision } from '../analysis/collisions.ts';
import { flipBit, fromText, hammingDistance, hexByte, toHex, toPrintable } from '../crypto/bytes.ts';
import { hmacSha256, sha256Pad, traceSha256 } from '../crypto/sha256.ts';
import { line } from '../ui/charts.ts';
import { button, choice, code, field, fill, formula, h, live, out, remember, row, section, slider } from '../ui/components.ts';
import { Params } from '../ui/params.ts';
import type { Lab } from './lab.ts';

const LIMIT = 200;

export const hashing: Lab = {
  id: 'hashing',
  title: 'Hashing and the avalanche effect',
  group: 'Integrity',
  summary: 'SHA-256 turns any message into 256 bits. Change one bit of the message and about half of them flip.',
  verdict: { kind: 'sound', text: 'No practical attack known on SHA-256' },
  mount(root, query) {
    const params = new Params('hashing', { text: 'The harbour gate opens at nine.', bit: '7', bits: '16', key: 'lamp-oil' }, query);
    const gridOut = out();
    const padOut = out();
    const roundsOut = out();
    const collisionOut = live();
    const macOut = out();

    const message = () => fromText(params.get('text'));
    const text = field({ label: 'Message', value: params.get('text'), rows: 2, role: 'plain', maxLength: LIMIT, onInput: (v) => (params.set({ text: v }), update()) });
    const bit = slider({ label: 'Bit to flip', min: 0, max: 7, value: 0, onInput: (v) => (params.set({ bit: String(v) }), update()) });
    const key = field({ label: 'Secret key', value: params.get('key'), role: 'key', maxLength: 80, onInput: (v) => (params.set({ key: v }), mac()) });

    function update() {
      const data = message();
      const max = Math.max(0, data.length * 8 - 1);
      const at = params.int('bit', 0, max);
      bit.setMax(max);
      bit.set(at);
      const one = traceSha256(data);
      const two = traceSha256(data.length ? flipBit(data, at) : fromText('!'));
      const changed = Array.from({ length: 256 }, (_, i) => ((one.digest[i >> 3]! ^ two.digest[i >> 3]!) >> (7 - (i & 7))) & 1);
      const count = changed.reduce((a, b) => a + b, 0);
      const other = data.length ? toPrintable(flipBit(data, at)) : '!';
      fill(
        gridOut,
        h('p', { class: 'hash' }, h('span', { class: 'mono is-plain' }, toPrintable(data) || '(empty)'), h('span', { class: 'mono hex' }, toHex(one.digest))),
        h('p', { class: 'hash' }, h('span', { class: 'mono is-plain' }, other), h('span', { class: 'mono hex' }, toHex(two.digest))),
        h('div', { class: 'bitmap', role: 'img', 'aria-label': `${count} of 256 bits differ` }, changed.map((c) => h('i', { class: c ? 'on' : '' }))),
        h('p', {}, h('strong', {}, `${count} of 256 bits changed`), ` (${((100 * count) / 256).toFixed(0)}%). Filled squares are the ones that differ.`),
      );

      const padded = sha256Pad(data);
      const zeros = padded.length - data.length - 9;
      fill(
        padOut,
        h(
          'p',
          { class: 'padding mono' },
          Array.from(padded, (b, i) => h('span', { class: i < data.length ? 'is-plain' : i === data.length ? 'one' : i >= padded.length - 8 ? 'length' : 'zero' }, hexByte(b))),
        ),
        h('p', {}, `The ${data.length} message bytes are followed by 80 (a single 1 bit), ${zeros} zero bytes, and the length in bits, ${data.length * 8}. That makes ${padded.length / 64} block${padded.length > 64 ? 's' : ''} of 64 bytes.`),
      );

      const bitsApart = one.rounds.map((words, r) => words.reduce((sum, w, i) => sum + hammingDistance(Uint8Array.of(w >>> 24, w >>> 16, w >>> 8, w), Uint8Array.of(two.rounds[r]![i]! >>> 24, two.rounds[r]![i]! >>> 16, two.rounds[r]![i]! >>> 8, two.rounds[r]![i]!)), 0));
      fill(
        roundsOut,
        line({ title: 'Bits that differ in the working state after each round, first block', values: bitsApart, max: 256, target: { value: 128, label: 'Half of all bits: 128' }, xLabel: 'round', unit: 'bits differ' }),
        bitsApart.at(-1) === 0 ? h('p', { class: 'note' }, 'The flipped bit is in a later block, so the first block is the same for both.') : null,
      );
      mac();
    }

    function mac() {
      const { inner, tag } = hmacSha256(fromText(params.get('key')), message());
      fill(
        macOut,
        formula('tag = H((key XOR 5c…) || H((key XOR 36…) || message))'),
        h('p', { class: 'hash' }, h('span', {}, 'Inner hash'), h('span', { class: 'mono hex' }, toHex(inner))),
        h('p', { class: 'hash' }, h('span', {}, 'Tag'), h('span', { class: 'mono hex is-key' }, toHex(tag))),
      );
    }

    let runs = 0;
    function hunt() {
      const bits = params.int('bits', 8, 32);
      const found = findCollision(bits, `offer ${++runs}-`);
      if (!found) return;
      const expected = expectedTries(bits);
      fill(
        collisionOut,
        h('p', {}, `Two different messages with the same first ${bits} bits, after `, h('strong', {}, `${found.tries.toLocaleString('en')} hashes`), ':'),
        h('p', { class: 'hash' }, h('span', { class: 'mono is-plain' }, found.first), code(found.hash)),
        h('p', { class: 'hash' }, h('span', { class: 'mono is-plain' }, found.second), code(found.hash)),
        h('p', {}, `The average is about ${expected.toLocaleString('en')}, even though there are ${(2 ** bits).toLocaleString('en')} possible values. For all 256 bits it would be about 2¹²⁸ hashes, which is out of reach.`),
      );
    }

    root.append(
      section('Flip one bit', 'The second line is the same message with one bit changed.', h('div', { class: 'controls' }, text.el, bit.el), gridOut),
      section('Inside the 64 rounds', 'The change starts small and takes over the whole state within a few rounds.', roundsOut),
      section('Padding', 'SHA-256 works on blocks of 64 bytes, so the message is filled up first.', padOut),
      section(
        'Hunt for a collision',
        'Two messages with the same hash are a collision. Cut the hash short and the birthday paradox makes them easy to find.',
        choice({
          label: 'Keep only the first',
          value: params.get('bits'),
          items: ['12', '16', '20', '24'].map((v) => ({ value: v, label: `${v} bits` })),
          onChange: (v) => params.set({ bits: v }),
        }),
        row(button('Find a collision', hunt, 'main')),
        collisionOut,
      ),
      section('Add a key: HMAC', 'A plain hash shows that a message changed by accident, but an attacker can simply hash the new message too. HMAC mixes in a secret key, so only someone with the key can make a valid tag.', key.el, macOut),
      remember(
        'A good hash resists three things: finding a message for a given hash (preimage), finding another message with the same hash as yours (second preimage), and finding any two that match (collision).',
        'An n-bit hash gives about n/2 bits of collision resistance, because of the birthday paradox.',
        'Don’t store passwords with plain SHA-256, because it’s too fast. Use a slow, salted function such as Argon2, scrypt or bcrypt.',
        'Hashing isn’t encryption. There is no key, and no way back.',
      ),
    );
    update();
    return undefined;
  },
};
