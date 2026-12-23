import { lettersOnly } from '../crypto/alphabet.ts';
import { playfairDecrypt, playfairEncrypt, playfairSquare, type PlayfairPair } from '../crypto/playfair.ts';
import { attempt, choice, field, fill, h, live, out, remember, section } from '../ui/components.ts';
import { Params } from '../ui/params.ts';
import type { Lab } from './lab.ts';

const RULES = {
  row: ['Same row', 'Take the letter to the right of each, wrapping around at the edge.', 'Take the letter to the left of each, wrapping around at the edge.'],
  column: ['Same column', 'Take the letter below each, wrapping around at the bottom.', 'Take the letter above each, wrapping around at the top.'],
  rectangle: ['Rectangle', 'Each letter keeps its own row and moves to the other letter’s column.', 'Each letter keeps its own row and moves to the other letter’s column.'],
} as const;

export const playfair: Lab = {
  id: 'playfair',
  title: 'Playfair cipher',
  group: 'Classical ciphers',
  summary: 'Letters are swapped two at a time using a 5 × 5 square, so single-letter counts no longer help an attacker.',
  verdict: { kind: 'broken', text: 'By counting letter pairs' },
  mount(root, query) {
    const params = new Params('playfair', { text: 'Hide the gold in the tree stump', key: 'PLAYFAIR EXAMPLE', way: 'encrypt' }, query);
    let active = 0;
    const squareOut = out();
    const pairsOut = out();
    const ruleOut = live();

    const text = field({ label: 'Text', value: params.get('text'), rows: 2, onInput: (v) => (params.set({ text: v }), update()) });
    const key = field({ label: 'Keyword', value: params.get('key'), role: 'key', maxLength: 60, onInput: (v) => (params.set({ key: v }), update()) });

    function update() {
      const decrypting = params.get('way') === 'decrypt';
      const { value, error } = attempt<PlayfairPair[]>(() =>
        decrypting ? playfairDecrypt(params.get('text'), params.get('key')) : playfairEncrypt(params.get('text'), params.get('key')),
      );
      text.error(error);
      const pairs = value ?? [];
      active = Math.min(active, Math.max(0, pairs.length - 1));
      const now = pairs[active];
      const letters = playfairSquare(params.get('key'));
      const fromKey = new Set(lettersOnly(params.get('key')).replace(/J/g, 'I')).size;
      const [inRole, outRole] = decrypting ? ['cipher', 'plain'] : ['plain', 'cipher'];
      fill(
        squareOut,
        h(
          'div',
          { class: 'playfair', role: 'img', 'aria-label': `Square: ${letters.match(/.{5}/g)!.join(', ')}` },
          [...letters].map((l, i) =>
            h('span', { class: `cell ${now?.input.includes(l) ? inRole : now?.output.includes(l) ? outRole : i < fromKey ? 'key' : ''}` }, l === 'I' ? 'I/J' : l),
          ),
        ),
      );
      fill(
        pairsOut,
        h(
          'div',
          { class: 'pairs' },
          pairs.map((p, i) =>
            h(
              'button',
              {
                type: 'button',
                class: `tape-column ${i === active ? 'active' : ''}`,
                'data-index': i,
                'aria-pressed': String(i === active),
                'aria-label': `${p.input} becomes ${p.output}`,
                onClick: () => {
                  active = i;
                  update();
                  pairsOut.querySelector<HTMLElement>(`[data-index="${i}"]`)?.focus();
                },
              },
              h('span', { class: `cell wide ${inRole}` }, p.input),
              h('span', { class: `cell wide ${outRole}` }, p.output),
            ),
          ),
        ),
      );
      const rule = now && RULES[now.rule];
      fill(
        ruleOut,
        now && rule
          ? [h('p', {}, h('strong', {}, `${now.input} → ${now.output}. ${rule[0]}. `), rule[decrypting ? 2 : 1])]
          : h('p', { class: 'note' }, 'Type some text to see its pairs.'),
        decrypting ? h('p', { class: 'note' }, 'Decrypted text keeps the X letters that were added as padding, and shows J as I.') : null,
      );
    }

    root.append(
      section(
        'Work through the pairs',
        'The message is split into pairs. If a pair would hold the same letter twice, an X goes in between. Pick a pair to see which rule applies.',
        choice({
          label: 'Direction',
          value: params.get('way'),
          items: [
            { value: 'encrypt', label: 'Encrypt' },
            { value: 'decrypt', label: 'Decrypt' },
          ],
          onChange: (way) => {
            // Carry the result over, so switching shows the round trip.
            const pairs = attempt(() => (params.get('way') === 'decrypt' ? playfairDecrypt : playfairEncrypt)(params.get('text'), params.get('key'))).value;
            const next = pairs?.map((p) => p.output).join('') ?? params.get('text');
            text.set(next);
            params.set({ way, text: next });
            update();
          },
        }),
        h('div', { class: 'controls' }, text.el, key.el),
        h('div', { class: 'split' }, h('div', {}, pairsOut, ruleOut), squareOut),
      ),
      remember(
        'Three rules: same row goes right, same column goes down, and anything else swaps columns.',
        'There are 600 possible letter pairs instead of 26 letters, so an attacker needs much more text, but pair counts still leak.',
        'If AB encrypts to XY, then BA encrypts to YX. That symmetry is a useful clue when breaking it.',
      ),
    );
    update();
    return undefined;
  },
};
