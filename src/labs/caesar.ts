import { allShifts, bestShift } from '../analysis/frequency.ts';
import { indexOf, letterAt, lettersOnly } from '../crypto/alphabet.ts';
import { caesarDecrypt, caesarEncrypt } from '../crypto/caesar.ts';
import { button, field, fill, formula, h, live, out, remember, row, section, slider, table, tape } from '../ui/components.ts';
import { s } from '../ui/dom.ts';
import { Params } from '../ui/params.ts';
import type { Lab } from './lab.ts';

/** Two rings of letters. The inner one turns by the shift. */
function wheel(shift: number, active: number): SVGSVGElement {
  const ring = (radius: number, kind: string, letter: (i: number) => string, marked: number) =>
    Array.from({ length: 26 }, (_, i) => {
      const angle = (i / 26) * 2 * Math.PI - Math.PI / 2;
      const [x, y] = [160 + radius * Math.cos(angle), 160 + radius * Math.sin(angle)];
      return s(
        'g',
        { class: `wheel-letter ${kind} ${i === marked ? 'marked' : ''}` },
        s('circle', { cx: x, cy: y, r: kind === 'cipher' ? 12 : 14 }),
        s('text', { x, y: y + 5, 'text-anchor': 'middle' }, letter(i)),
      );
    });
  return s(
    'svg',
    { viewBox: '0 0 320 320', class: 'wheel', role: 'img', 'aria-label': `Cipher wheel turned by ${shift}. A lines up with ${letterAt(shift)}.` },
    ring(140, 'plain', (i) => letterAt(i), active),
    ring(104, 'cipher', (i) => letterAt(i + shift), active),
    s('text', { x: 160, y: 156, 'text-anchor': 'middle', class: 'wheel-shift' }, shift),
    s('text', { x: 160, y: 182, 'text-anchor': 'middle', class: 'wheel-note' }, 'shift'),
  );
}

export const caesar: Lab = {
  id: 'caesar',
  title: 'Caesar cipher',
  group: 'Classical ciphers',
  summary: 'Every letter moves the same number of places along the alphabet. There are only 26 possible keys.',
  verdict: { kind: 'broken', text: 'By trying all 26 shifts' },
  mount(root, query) {
    const params = new Params('caesar', { text: 'Meet me by the old lighthouse at nine', k: '3', c: '' }, query);
    let active = 0;

    const tapeOut = out();
    const wheelOut = out();
    const mathOut = live();
    const crackOut = out();

    const text = field({ label: 'Message', value: params.get('text'), rows: 2, role: 'plain', onInput: (value) => (params.set({ text: value }), update()) });
    const shift = slider({ label: 'Shift (the key)', min: 0, max: 25, value: params.int('k', 0, 25), onInput: (value) => (params.set({ k: String(value) }), update()) });
    const cipher = field({ label: 'Ciphertext to break', value: params.get('c'), rows: 2, role: 'cipher', onInput: (value) => (params.set({ c: value }), crack()) });

    function update() {
      const k = params.int('k', 0, 25);
      const plain = lettersOnly(params.get('text'));
      active = Math.min(active, Math.max(0, plain.length - 1));
      const sent = caesarEncrypt(plain, k);
      fill(
        tapeOut,
        tape(
          [
            { role: 'plain', label: 'Plaintext', cells: [...plain] },
            { role: 'cipher', label: 'Ciphertext', cells: [...sent] },
          ],
          { active, onPick: (i) => ((active = i), update(), tapeOut.querySelector<HTMLElement>(`[data-index="${i}"]`)?.focus()) },
        ),
      );
      const x = plain ? indexOf(plain[active]!) : 0;
      fill(wheelOut, wheel(k, plain ? x : -1));
      fill(
        mathOut,
        plain
          ? [
              formula('E(x) = (x + k) mod 26'),
              formula(`${plain[active]} is ${x}, so (${x} + ${k}) mod 26 = ${(x + k) % 26}, which is ${sent[active]}`),
              h('p', { class: 'note' }, 'Pick any letter on the tape to see its sum.'),
            ]
          : h('p', { class: 'note' }, 'Type a message with at least one letter.'),
      );
      if (!params.get('c')) crack();
    }

    function crack() {
      const target = params.get('c') || caesarEncrypt(params.get('text'), params.int('k', 0, 25));
      cipher.input.placeholder = target;
      if (!lettersOnly(target)) {
        fill(crackOut);
        return;
      }
      const best = bestShift(target);
      const worst = Math.max(...allShifts(target).map((g) => g.chi));
      fill(
        crackOut,
        h('p', {}, 'Best match: shift ', h('strong', {}, best.shift), ', which reads “', h('span', { class: 'is-plain mono' }, caesarDecrypt(target, best.shift).slice(0, 90)), '”.'),
        table(
          ['Shift', 'What it would say', 'Distance from English'],
          allShifts(target).map((g) => ({
            mark: g.shift === best.shift,
            cells: [
              h('span', { class: 'mono' }, g.shift),
              h('span', { class: 'mono preview' }, g.text.slice(0, 60)),
              h('span', { class: 'meter' }, h('i', { style: { width: `${Math.max(2, (100 * g.chi) / worst)}%` } }), h('span', { class: 'mono' }, g.chi.toFixed(0))),
            ],
          })),
          'All 26 decryptions',
        ),
      );
    }

    root.append(
      section(
        'Turn the wheel',
        'Read from the outer ring to the inner ring to encrypt, and the other way to decrypt.',
        h('div', { class: 'split' }, h('div', {}, text.el, shift.el, tapeOut, mathOut), wheelOut),
      ),
      section(
        'Break it',
        'Try every shift and measure how far the letter counts are from ordinary English (chi-squared). The smallest distance is almost always the right key. Leave the box empty to attack your own message.',
        cipher.el,
        row(button('Load a mystery message', () => {
          const mystery = caesarEncrypt('The harbour master leaves the key under the third step every evening', 17);
          cipher.set(mystery);
          params.set({ c: mystery });
          crack();
        })),
        crackOut,
      ),
      remember(
        'Encryption is addition mod 26, and decryption is subtraction mod 26.',
        'Security needs a key space too large to search. Here it’s 26, and one of those keys does nothing.',
        'ROT13 is a Caesar shift of 13. Doing it twice gives the message back.',
      ),
    );
    update();
    crack();
    return undefined;
  },
};
