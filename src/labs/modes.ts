import { bytes, flipBit, fromHex, fromText, toHex, toPrintable, type Bytes } from '../crypto/bytes.ts';
import { BLOCK, decryptMode, encryptMode, incrementCounter, MODES, pad, type Mode } from '../crypto/modes.ts';
import { attempt, choice, field, fill, h, live, out, remember, section, slider } from '../ui/components.ts';
import { Params } from '../ui/params.ts';
import { lighthouse, picture } from '../ui/pictures.ts';
import type { Lab } from './lab.ts';

const KEY = fromHex('2b7e151628aed2a6abf7158809cf4f3c');
const IV = fromHex('f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff');

const FORMULA: Record<Mode, [string, string]> = {
  ECB: ['C[i] = E(P[i])', 'Each block is encrypted on its own. Equal blocks give equal ciphertext.'],
  CBC: ['C[i] = E(P[i] XOR C[i-1])', 'Each block is mixed with the ciphertext before it. The first one uses a random IV.'],
  CTR: ['C[i] = P[i] XOR E(counter + i)', 'AES encrypts a counter to make a keystream, and the message is XORed with it. No padding needed.'],
};

const blocks = (data: Uint8Array): Bytes[] =>
  Array.from({ length: Math.ceil(data.length / BLOCK) }, (_, i) => bytes(data.subarray(i * BLOCK, (i + 1) * BLOCK)));

export const modes: Lab = {
  id: 'modes',
  title: 'Block cipher modes',
  group: 'Modern secret-key',
  summary: 'AES only handles 16 bytes. A mode decides how to encrypt anything longer, and a bad mode leaks even when the cipher is perfect.',
  verdict: { kind: 'conditional', text: 'CBC and CTR need a message check too. Never use ECB' },
  mount(root, query) {
    const params = new Params('modes', { mode: 'ECB', text: 'PAY ALICE 100 $ PAY ALICE 100 $ PAY MALLORY 9 $', bit: '133' }, query);
    const mode = (): Mode => MODES.find((m) => m === params.get('mode')) ?? 'ECB';
    const pictureOut = out();
    const chainOut = out();
    const damageOut = live();
    const original = lighthouse();

    const text = field({ label: 'Message', value: params.get('text'), rows: 2, role: 'plain', maxLength: 96, onInput: (v) => (params.set({ text: v }), update()) });
    const bit = slider({
      label: 'Ciphertext bit to flip',
      min: 0,
      max: 127,
      value: 0,
      format: (v) => `${v} (block ${Math.floor(v / 128) + 1})`,
      onInput: (v) => (params.set({ bit: String(v) }), update()),
    });

    function pictures() {
      const encrypted = encryptMode(mode(), original, KEY, IV);
      const all = blocks(encrypted).map(toHex);
      const repeats = all.length - new Set(all).size;
      fill(
        pictureOut,
        h('div', { class: 'pictures' }, picture(original, 'The picture'), picture(encrypted, `Encrypted with AES-128 in ${mode()} mode`)),
        h('p', {}, repeats ? `${repeats.toLocaleString('en')} of ${all.length.toLocaleString('en')} encrypted blocks are copies of another block, so the shapes show through without the key.` : `None of the ${all.length.toLocaleString('en')} encrypted blocks repeats, so nothing shows through.`),
      );
    }

    function update() {
      const m = mode();
      const data = fromText(params.get('text'));
      const input = m === 'CTR' ? data : pad(data);
      if (!input.length) {
        fill(chainOut, h('p', { class: 'note' }, 'Type a message to see its blocks.'));
        fill(damageOut);
        return;
      }
      const sent = encryptMode(m, input, KEY, IV);
      const seen = blocks(sent).map(toHex);
      let counter: Bytes = IV;
      fill(
        chainOut,
        h('p', { class: 'formula mono' }, FORMULA[m][0]),
        h('p', {}, FORMULA[m][1]),
        h(
          'ol',
          { class: 'chain' },
          blocks(input).map((b, i) => {
            const mixed = m === 'CBC' ? (i ? seen[i - 1]! : toHex(IV)) : m === 'CTR' ? toHex(counter) : null;
            counter = incrementCounter(counter);
            const copy = seen.indexOf(seen[i]!) !== i;
            return h(
              'li',
              {},
              h('span', { class: 'chain-label' }, `Block ${i + 1}`),
              h('span', { class: 'mono is-plain' }, toPrintable(b)),
              mixed ? h('span', { class: 'mono is-key small' }, `${m === 'CBC' ? (i ? 'XOR block above' : 'XOR IV') : 'counter'} ${mixed}`) : null,
              h('span', { class: `mono hex ${copy ? 'repeat' : ''}` }, seen[i]!),
              copy ? h('span', { class: 'flag' }, `Same as block ${seen.indexOf(seen[i]!) + 1}`) : null,
            );
          }),
        ),
        m === 'CTR' ? null : h('p', { class: 'note' }, `The dots at the end are PKCS#7 padding: ${input.length - data.length === 1 ? 'one byte with the value 1' : `${input.length - data.length} bytes, each with the value ${input.length - data.length}`}.`),
      );

      bit.setMax(sent.length * 8 - 1);
      const at = params.int('bit', 0, sent.length * 8 - 1);
      bit.set(at);
      const { value: received } = attempt(() => decryptMode(m, flipBit(sent, at), KEY, IV));
      if (!received) return;
      const changed = Array.from(received, (b, i) => b !== input[i]);
      const hit = Math.floor(at / 128) + 1;
      const damaged = blocks(received).map((_, i) => changed.slice(i * BLOCK, (i + 1) * BLOCK).filter(Boolean).length);
      fill(
        damageOut,
        h(
          'p',
          { class: 'reading mono' },
          Array.from(received, (b, i) => h('span', { class: changed[i] ? 'bad' : '' }, toPrintable([b]))),
        ),
        h(
          'p',
          {},
          damaged
            .map((count, i) => (count ? `Block ${i + 1}: ${count} byte${count > 1 ? 's' : ''} wrong` : null))
            .filter(Boolean)
            .join('. '),
          '. ',
          {
            ECB: 'The damage stays in one block.',
            CBC: `Block ${hit} is scrambled, and the same bit flips in the block after it, if there is one.`,
            CTR: 'Exactly the bit you flipped changes. An attacker who knows the message can edit it without the key.',
          }[m],
        ),
      );
    }

    root.append(
      choice({
        label: 'Mode',
        value: mode(),
        items: MODES.map((m) => ({ value: m, label: m })),
        onChange: (m) => (params.set({ mode: m }), pictures(), update()),
      }),
      section('Encrypt a picture', 'Every pixel is one byte, and every 16 pixels are one AES block. The key is the same in all three modes.', pictureOut),
      section('Follow the blocks', 'The sample message repeats its first block on purpose.', text.el, chainOut),
      section('Flip a bit on the way', 'Someone changes one bit of the ciphertext. Here is what the receiver decrypts. Wrong bytes are marked.', bit.el, damageOut),
      remember(
        'ECB leaks which blocks are equal. Don’t use it for anything longer than one block.',
        'CBC needs an unpredictable IV for each message. CTR needs a nonce that never repeats under the same key.',
        'None of these three notices tampering. Real systems use authenticated encryption, such as AES-GCM.',
      ),
    );
    pictures();
    update();
    return undefined;
  },
};
