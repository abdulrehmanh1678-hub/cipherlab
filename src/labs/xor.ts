import { cribDrag } from '../analysis/cribDrag.ts';
import { seeded } from '../analysis/random.ts';
import { bytes, fromText, hexByte, toBits, toHex, xor, type Bytes } from '../crypto/bytes.ts';
import { attempt, field, fill, formula, h, live, out, remember, section, table, tape } from '../ui/components.ts';
import { Params } from '../ui/params.ts';
import { doorKey, HEIGHT, lighthouse, picture, WIDTH } from '../ui/pictures.ts';
import type { Lab } from './lab.ts';

/** Repeatable pad bytes for the demo. A real pad has to come from a secure random source. */
const demoPad = (length: number, seed: number): Bytes => {
  const random = seeded(seed);
  return bytes(Array.from({ length }, () => Math.floor(random() * 256)));
};

const show = (b: number) => (b === 32 ? '␣' : b > 32 && b < 127 ? String.fromCharCode(b) : '·');

export const xorLab: Lab = {
  id: 'one-time-pad',
  title: 'XOR and the one-time pad',
  group: 'Modern secret-key',
  summary: 'XOR a message with random bytes and it can’t be broken, by anyone, ever. Use the same bytes twice and it falls apart.',
  verdict: { kind: 'conditional', text: 'Perfect if the pad is random and used once' },
  mount(root, query) {
    const params = new Params(
      'one-time-pad',
      { a: 'send the boats at nine tonight', b: 'keep the harbour light dark', crib: 'harbour' },
      query,
    );
    let active = 0;
    const tapeOut = out();
    const mathOut = live();
    const dragOut = live();

    const a = field({ label: 'First message', value: params.get('a'), role: 'plain', maxLength: 60, onInput: (v) => (params.set({ a: v }), update()) });
    const b = field({ label: 'Second message, same pad', value: params.get('b'), role: 'plain', maxLength: 60, onInput: (v) => (params.set({ b: v }), drag()) });
    const crib = field({ label: 'Guess a word (the crib)', value: params.get('crib'), maxLength: 30, onInput: (v) => (params.set({ crib: v }), drag()) });

    function update() {
      const { value } = attempt(() => fromText(params.get('a')));
      const plain = value ?? bytes([]);
      const pad = demoPad(plain.length, 11);
      const sent = xor(plain, pad);
      active = Math.min(active, Math.max(0, plain.length - 1));
      fill(
        tapeOut,
        tape(
          [
            { role: 'plain', label: 'Message', cells: [...plain].map(show) },
            { role: 'key', label: 'Pad', cells: [...pad].map(hexByte) },
            { role: 'cipher', label: 'Sent', cells: [...sent].map(hexByte) },
          ],
          { active, onPick: (i) => ((active = i), update(), tapeOut.querySelector<HTMLElement>(`[data-index="${i}"]`)?.focus()) },
        ),
      );
      fill(
        mathOut,
        plain.length
          ? h(
              'div',
              { class: 'bits' },
              formula(h('span', { class: 'is-plain' }, toBits(plain[active]!)), `  ${show(plain[active]!)} = ${hexByte(plain[active]!)}`),
              formula(h('span', { class: 'is-key' }, toBits(pad[active]!)), `  pad = ${hexByte(pad[active]!)}`),
              formula(h('span', { class: 'is-cipher' }, toBits(sent[active]!)), `  1 where they differ = ${hexByte(sent[active]!)}`),
            )
          : h('p', { class: 'note' }, 'Type a message to see its bits.'),
      );
      drag();
    }

    function drag() {
      const [first, second] = [fromText(params.get('a')), fromText(params.get('b'))];
      const pad = demoPad(Math.max(first.length, second.length), 11);
      const mixed = xor(xor(first, pad), xor(second, pad));
      const hits = cribDrag(mixed, params.get('crib'));
      const good = hits.filter((hit) => hit.plausible);
      fill(
        dragOut,
        h('p', {}, 'C₁ XOR C₂ = ', h('span', { class: 'mono' }, toHex(mixed).match(/../g)?.join(' ') ?? '')),
        hits.length
          ? [
              table(
                ['Position', 'What the other message would say there'],
                (good.length ? good : hits.slice(0, 8)).map((hit) => ({ cells: [h('span', { class: 'mono' }, hit.offset), h('span', { class: 'mono is-plain' }, hit.text)] })),
                good.length ? `${good.length} of ${hits.length} positions give only letters and spaces. Look for the one that reads like a real phrase.` : 'No position gives readable letters, so that word is probably not there.',
              ),
            ]
          : h('p', { class: 'note' }, 'Type a word shorter than both messages.'),
      );
    }

    const size = WIDTH * HEIGHT;
    const [one, two, pad] = [lighthouse(), doorKey(), demoPad(size, 99)];
    const [sentOne, sentTwo] = [xor(one, pad), xor(two, pad)];

    root.append(
      section('One byte at a time', 'XOR gives 1 where two bits differ. Doing it twice with the same pad gives the message back, so encryption and decryption are the same step.', a.el, tapeOut, mathOut),
      section(
        'What happens when a pad is reused',
        'Two pictures, encrypted with the same pad. Each one alone looks like static. XOR the two encrypted pictures together and the pad cancels out.',
        h(
          'div',
          { class: 'pictures' },
          picture(sentOne, 'First encrypted picture'),
          picture(sentTwo, 'Second encrypted picture'),
          picture(xor(sentOne, sentTwo), 'The two XORed together, with no key'),
        ),
      ),
      section(
        'Read both messages by guessing one word',
        'With text it works the same way. Slide a likely word along C₁ XOR C₂. Where the guess is right, part of the other message appears. This is called crib dragging.',
        h('div', { class: 'controls' }, b.el, crib.el),
        dragOut,
      ),
      remember(
        'A one-time pad is perfectly secret only if the key is truly random, at least as long as the message, kept secret and never reused.',
        'C₁ XOR C₂ = P₁ XOR P₂. The key drops out as soon as it’s used twice.',
        'Stream ciphers and AES-CTR have the same weakness if a nonce repeats, which is why nonces must be unique.',
      ),
    );
    update();
    return undefined;
  },
};
