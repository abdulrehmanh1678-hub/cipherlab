import { gmul, MIX, SBOX, traceBlock, type AesStep } from '../crypto/aes.ts';
import { flipBit, fromHex, hammingDistance, hexByte, toBits, toHex } from '../crypto/bytes.ts';
import { line } from '../ui/charts.ts';
import { attempt, button, choice, code, field, fill, formula, h, live, out, remember, row, section, slider, stepper } from '../ui/components.ts';
import { Params } from '../ui/params.ts';
import type { Lab } from './lab.ts';

const KEYS: Record<'128' | '192' | '256', string> = {
  '128': '2b7e151628aed2a6abf7158809cf4f3c',
  '192': '000102030405060708090a0b0c0d0e0f1011121314151617',
  '256': '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f',
};

const ABOUT = {
  input: 'The 16 bytes fill a 4 × 4 grid, column by column.',
  SubBytes: 'Each byte is replaced using a fixed table, the S-box. This is the only step that isn’t linear, and without it AES could be solved with plain algebra.',
  ShiftRows: 'Row 0 stays, row 1 moves left by one, row 2 by two and row 3 by three. This spreads each column over all four columns.',
  MixColumns: 'Each column is multiplied by a fixed matrix, so every output byte depends on all four bytes of its column. The last round leaves this step out.',
  AddRoundKey: 'The state is XORed with this round’s key. It’s the only step that uses the key.',
} as const;

function grid(label: string, state: Uint8Array, role: string, marked: readonly number[], onPick?: (i: number) => void): HTMLElement {
  return h(
    'div',
    { class: 'state' },
    h('p', { class: 'state-name' }, label),
    h(
      'div',
      { class: 'state-grid', role: 'group', 'aria-label': `${label}: ${toHex(state)}` },
      Array.from(state, (b, i) => {
        const props = { class: `cell ${role} ${marked.includes(i) ? 'marked' : ''}`, style: { 'grid-row': (i % 4) + 1, 'grid-column': Math.floor(i / 4) + 1 } };
        return onPick
          ? h('button', { ...props, type: 'button', 'data-index': i, 'aria-label': `Row ${i % 4}, column ${Math.floor(i / 4)}: ${hexByte(b)}`, onClick: () => onPick(i) }, hexByte(b))
          : h('span', props, hexByte(b));
      }),
    ),
  );
}

/** Which bytes of the earlier state feed output byte i. */
function sources(op: AesStep['op'], i: number): number[] {
  if (op === 'ShiftRows') return [(i + 4 * (i % 4)) % 16];
  if (op === 'MixColumns') return [0, 1, 2, 3].map((k) => i - (i % 4) + k);
  return [i];
}

function explain(step: AesStep, before: Uint8Array, i: number): (HTMLElement | string)[] {
  const [r, result, from] = [i % 4, step.state[i]!, before[i]!];
  switch (step.op) {
    case 'SubBytes':
      return [formula(`S-box[${hexByte(from)}] = ${hexByte(SBOX[from]!)}`), h('p', { class: 'note' }, `Look up row ${(from >> 4).toString(16)}, column ${(from & 15).toString(16)}. The table is the inverse in GF(2⁸), then a fixed mix of bits.`)];
    case 'ShiftRows':
      return [formula(r ? `${hexByte(result)} came from ${r} place${r > 1 ? 's' : ''} to the right in row ${r}` : `Row 0 does not move, so ${hexByte(result)} stays`)];
    case 'MixColumns': {
      const column = [0, 1, 2, 3].map((k) => before[i - r + k]!);
      const weights = column.map((_, k) => MIX[(k - r + 4) % 4]!);
      return [
        formula(`${column.map((b, k) => `${weights[k]}·${hexByte(b)}`).join(' XOR ')}`),
        formula(`= ${column.map((b, k) => hexByte(gmul(b, weights[k]!))).join(' XOR ')} = ${hexByte(result)}`),
        h('p', { class: 'note' }, 'Multiplying by 2 shifts the bits left, and XORs with 1b if a 1 fell off the end. Multiplying by 3 is that result XOR the byte itself.'),
      ];
    }
    case 'AddRoundKey':
      return [formula(`${toBits(from)} XOR ${toBits(step.roundKey![i]!)} = ${toBits(result)}`), formula(`${hexByte(from)} XOR ${hexByte(step.roundKey![i]!)} = ${hexByte(result)}`)];
    default:
      return [formula(`Byte ${i} goes to row ${r}, column ${Math.floor(i / 4)}`)];
  }
}

export const aesLab: Lab = {
  id: 'aes',
  title: 'AES, one step at a time',
  group: 'Modern secret-key',
  summary: 'The cipher behind Wi-Fi, disk encryption and most of the web. It repeats four simple steps for 10, 12 or 14 rounds.',
  verdict: { kind: 'sound', text: 'No practical attack known when used properly' },
  mount(root, query) {
    const params = new Params(
      'aes',
      { size: '128', key: KEYS['128'], block: '3243f6a8885a308d313198a2e0370734', step: '2', byte: '0', bit: '0' },
      query,
    );
    let steps: AesStep[] = [];
    const stage = out();
    const about = live();
    const track = h('div', { class: 'rounds', role: 'group', 'aria-label': 'Jump to a round' });
    const chartOut = out();

    const key = field({ label: 'Key (hex)', value: params.get('key'), role: 'key', maxLength: 96, onInput: (v) => (params.set({ key: v }), compute()) });
    const block = field({ label: 'Block to encrypt (16 bytes, hex)', value: params.get('block'), role: 'plain', maxLength: 60, onInput: (v) => (params.set({ block: v }), compute()) });
    const size = choice({
      label: 'Key size',
      value: params.get('size'),
      items: ['128', '192', '256'].map((v) => ({ value: v, label: `${v} bits` })),
      onChange: (v) => {
        const next = KEYS[v as keyof typeof KEYS];
        key.set(next);
        params.set({ size: v, key: next });
        compute();
      },
    });
    const walk = stepper({
      label: 'Step',
      count: () => Math.max(1, steps.length),
      value: 0,
      onStep: (i) => (params.set({ step: String(i) }), draw()),
    });
    const bit = slider({ label: 'Bit to flip', min: 0, max: 127, value: params.int('bit', 0, 127), onInput: (v) => (params.set({ bit: String(v) }), avalanche()) });

    function compute() {
      const parsedKey = attempt(() => {
        const bytes = fromHex(params.get('key'));
        if (![16, 24, 32].includes(bytes.length)) throw new Error(`A key is 32, 48 or 64 hex digits. This one has ${bytes.length * 2}.`);
        return bytes;
      });
      const parsedBlock = attempt(() => {
        const bytes = fromHex(params.get('block'));
        if (bytes.length !== 16) throw new Error(`A block is 32 hex digits. This one has ${bytes.length * 2}.`);
        return bytes;
      });
      key.error(parsedKey.error);
      block.error(parsedBlock.error);
      if (!parsedKey.value || !parsedBlock.value) return;
      steps = traceBlock(parsedBlock.value, parsedKey.value);
      walk.set(params.int('step', 0, steps.length - 1));
      draw();
      avalanche();
    }

    function draw() {
      const index = params.int('step', 0, steps.length - 1);
      const byte = params.int('byte', 0, 15);
      const step = steps[index]!;
      const before = index ? steps[index - 1]!.state : step.state;
      const last = steps.at(-1)!.round;
      const pickByte = (i: number) => {
        params.set({ byte: String(i) });
        draw();
        stage.querySelector<HTMLElement>(`[data-index="${i}"]`)?.focus();
      };
      const from = index ? sources(step.op, byte) : [];
      const isFirst = index <= 1;
      const isLast = index === steps.length - 1;
      fill(
        stage,
        h('h3', {}, step.op === 'input' ? 'Start: load the block' : `Round ${step.round} of ${last}: ${step.op}`),
        h(
          'div',
          { class: 'stage' },
          index ? grid('Before', before, isFirst ? 'plain' : 'number', from) : null,
          step.roundKey ? h('span', { class: 'operator', 'aria-hidden': 'true' }, 'XOR') : null,
          step.roundKey ? grid(`Round key ${step.round}`, step.roundKey, 'key', from) : null,
          index ? h('span', { class: 'operator', 'aria-hidden': 'true' }, step.roundKey ? '=' : '→') : null,
          grid(isLast ? 'Ciphertext' : 'After', step.state, isLast ? 'cipher' : index ? 'number' : 'plain', [byte], pickByte),
        ),
      );
      fill(about, h('p', {}, ABOUT[step.op]), explain(step, before, byte), h('p', { class: 'note' }, 'Pick a byte in the right-hand grid to see where it came from.'));
      fill(
        track,
        Array.from({ length: last + 1 }, (_, r) => {
          const first = steps.findIndex((s) => s.round === r && s.op !== 'input');
          return h('button', { type: 'button', class: r === step.round ? 'on' : '', 'aria-label': `Round ${r}`, 'aria-pressed': String(r === step.round), onClick: () => (params.set({ step: String(first) }), walk.stop(), walk.set(first), draw()) }, r);
        }),
        h('span', { class: 'result mono is-cipher' }, toHex(steps.at(-1)!.state)),
      );
    }

    function avalanche() {
      const flipped = traceBlock(flipBit(steps[0]!.state, params.int('bit', 0, 127)), fromHex(params.get('key')));
      const last = steps.at(-1)!.round;
      const values = Array.from({ length: last + 1 }, (_, r) => {
        const at = steps.findLastIndex((s) => s.round === r);
        return hammingDistance(steps[at]!.state, flipped[at]!.state);
      });
      fill(
        chartOut,
        line({ title: 'Bits that differ after each round, out of 128', values, max: 128, target: { value: 64, label: 'Half of all bits: 64' }, xLabel: 'round', unit: 'bits differ' }),
        h('p', {}, `After two rounds that single bit has already changed ${values[2]} bits. The final ciphertexts differ in ${values[last]} of 128.`),
      );
    }

    root.append(
      section(
        'Follow one block',
        ['This starts with the worked example from Appendix B of the AES standard, FIPS 197, so you can check every state against the published one.'],
        size,
        h('div', { class: 'controls' }, block.el, key.el),
        row(
          button('Use a text message', () => {
            const text = 'Meet me at nine!';
            const hex = toHex(new TextEncoder().encode(text));
            block.set(hex);
            params.set({ block: hex });
            compute();
          }),
          button('Back to the FIPS 197 example', () => {
            block.set('3243f6a8885a308d313198a2e0370734');
            key.set(KEYS['128']);
            params.set({ block: '3243f6a8885a308d313198a2e0370734', key: KEYS['128'] });
            compute();
          }),
        ),
        track,
        walk.el,
        stage,
        about,
      ),
      section('Flip one bit', 'Change a single bit of the message and watch the change spread. This is diffusion, also called the avalanche effect.', bit.el, chartOut),
      remember(
        [code('SubBytes'), ' gives confusion. ', code('ShiftRows'), ' and ', code('MixColumns'), ' give diffusion. ', code('AddRoundKey'), ' brings in the key.'],
        '128-bit keys use 10 rounds, 192-bit keys use 12 and 256-bit keys use 14. The block is always 128 bits.',
        'The last round has no MixColumns, and one extra AddRoundKey happens before round 1.',
      ),
    );
    compute();
    return () => walk.stop();
  },
};

