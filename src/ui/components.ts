import { append, fill, h, type Child } from './dom.ts';

let ids = 0;
const nextId = () => `f${++ids}`;

/** Runs fn and returns its result, or the message to show when the input doesn't work. */
export function attempt<T>(fn: () => T): { value: T; error: null } | { value: null; error: string } {
  try {
    return { value: fn(), error: null };
  } catch (error) {
    return { value: null, error: error instanceof Error ? error.message : String(error) };
  }
}

interface FieldOptions {
  label: string;
  value: string;
  onInput: (value: string) => void;
  hint?: string;
  rows?: number;
  mono?: boolean;
  /** Colours the text as readable, encrypted or key material. */
  role?: 'plain' | 'cipher' | 'key';
  maxLength?: number;
  inputmode?: string;
}

export interface Field {
  el: HTMLElement;
  input: HTMLInputElement | HTMLTextAreaElement;
  set(value: string): void;
  error(message: string | null): void;
}

export function field(options: FieldOptions): Field {
  const id = nextId();
  const props = {
    id,
    class: `input ${options.mono === false ? '' : 'mono'} ${options.role ? `is-${options.role}` : ''}`,
    spellcheck: 'false',
    autocomplete: 'off',
    autocapitalize: 'off',
    maxlength: options.maxLength ?? 2000,
    inputmode: options.inputmode,
    'aria-describedby': `${id}-note`,
    onInput: (event: Event) => options.onInput((event.target as HTMLInputElement).value),
  };
  const input = options.rows ? h('textarea', { ...props, rows: options.rows }) : h('input', { ...props, type: 'text' });
  input.value = options.value;
  const note = h('p', { id: `${id}-note`, class: 'note' }, options.hint);
  return {
    el: h('div', { class: 'field' }, h('label', { for: id }, options.label), input, note),
    input,
    set: (value) => (input.value = value),
    error(message) {
      input.setAttribute('aria-invalid', String(message !== null));
      note.classList.toggle('error', message !== null);
      note.textContent = message ?? options.hint ?? '';
    },
  };
}

export function slider(options: {
  label: string;
  min: number;
  max: number;
  value: number;
  onInput: (value: number) => void;
  format?: (value: number) => string;
}): { el: HTMLElement; set(value: number): void; setMax(max: number): void } {
  const id = nextId();
  const format = options.format ?? String;
  const output = h('output', { for: id, class: 'mono' }, format(options.value));
  const input = h('input', {
    id,
    type: 'range',
    min: options.min,
    max: options.max,
    value: options.value,
    onInput: () => {
      output.textContent = format(Number(input.value));
      options.onInput(Number(input.value));
    },
  });
  input.value = String(options.value);
  return {
    el: h('div', { class: 'field slider' }, h('label', { for: id }, options.label, ' ', output), input),
    set(value) {
      input.value = String(value);
      output.textContent = format(value);
    },
    setMax(max) {
      input.max = String(max);
      output.textContent = format(Number(input.value));
    },
  };
}

export function choice<T extends string>(options: {
  label: string;
  value: T;
  items: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}): HTMLElement {
  const name = nextId();
  return h(
    'fieldset',
    { class: 'choice' },
    h('legend', {}, options.label),
    options.items.map((item) =>
      h(
        'label',
        {},
        h('input', {
          type: 'radio',
          name,
          checked: item.value === options.value,
          onChange: () => options.onChange(item.value),
        }),
        h('span', {}, item.label),
      ),
    ),
  );
}

export function select<T extends string>(options: {
  label: string;
  value: T;
  items: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}): HTMLElement {
  const id = nextId();
  const el = h(
    'select',
    { id, class: 'input', onChange: () => options.onChange(el.value as T) },
    options.items.map((item) => h('option', { value: item.value }, item.label)),
  );
  el.value = options.value;
  return h('div', { class: 'field' }, h('label', { for: id }, options.label), el);
}

export function button(label: string, onClick: () => void, kind: 'main' | 'quiet' = 'quiet'): HTMLButtonElement {
  return h('button', { type: 'button', class: `button ${kind}`, onClick }, label);
}

export function section(title: string, intro: Child, ...children: Child[]): HTMLElement {
  return h('section', { class: 'part' }, h('h2', {}, title), intro ? h('p', { class: 'intro' }, intro) : null, children);
}

export const row = (...children: Child[]): HTMLElement => h('div', { class: 'row' }, children);
export const code = (text: string | number | bigint, role = ''): HTMLElement =>
  h('code', { class: role && `is-${role}` }, String(text));
export const formula = (...children: Child[]): HTMLElement => h('p', { class: 'formula mono' }, children);

/** Output region that screen readers announce politely when it changes. */
export const live = (): HTMLElement => h('div', { class: 'out', 'aria-live': 'polite' });
export const out = (): HTMLElement => h('div', { class: 'out' });

export function table(head: Child[], rows: { cells: Child[]; mark?: boolean }[], caption?: string): HTMLElement {
  return h(
    'div',
    { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': caption ?? 'Table' },
    h(
      'table',
      {},
      caption ? h('caption', {}, caption) : null,
      h('thead', {}, h('tr', {}, head.map((cell) => h('th', { scope: 'col' }, cell)))),
      h('tbody', {}, rows.map((r) => h('tr', { class: r.mark && 'mark' }, r.cells.map((cell) => h('td', {}, cell))))),
    ),
  );
}

export type Role = 'plain' | 'cipher' | 'key' | 'number';

export interface TapeRow {
  role: Role;
  label: string;
  cells: readonly string[];
}

const TAPE_LIMIT = 120;

/** Letters lined up in columns: readable text on top, key in the middle, ciphertext underneath. */
export function tape(rows: TapeRow[], options: { active?: number; onPick?: (index: number) => void } = {}): HTMLElement {
  const length = Math.max(0, ...rows.map((r) => r.cells.length));
  const shown = Math.min(length, TAPE_LIMIT);
  const legend = h(
    'div',
    { class: 'tape-legend', 'aria-hidden': 'true' },
    rows.map((r) => h('span', { class: `tag ${r.role}` }, r.label)),
  );
  const columns = Array.from({ length: shown }, (_, i) => {
    const cells = rows.map((r) => h('span', { class: `cell ${r.role}` }, r.cells[i] ?? ''));
    const label = rows.map((r) => `${r.label} ${r.cells[i] ?? 'blank'}`).join(', ');
    return options.onPick
      ? h(
          'button',
          {
            type: 'button',
            class: `tape-column ${i === options.active ? 'active' : ''}`,
            'aria-label': label,
            'aria-pressed': String(i === options.active),
            'data-index': i,
            onClick: () => options.onPick?.(i),
          },
          cells,
        )
      : h('span', { class: 'tape-column' }, cells);
  });
  return h(
    'div',
    { class: 'tape' },
    legend,
    h('div', { class: 'tape-run' }, columns),
    length > shown ? h('p', { class: 'note' }, `Showing the first ${shown} of ${length} letters.`) : null,
  );
}

export interface StepperHandle {
  el: HTMLElement;
  set(index: number): void;
}

/** Previous, next, play and a slider for walking through a fixed number of steps. */
export function stepper(options: {
  label: string;
  count: () => number;
  value: number;
  onStep: (index: number) => void;
  interval?: number;
}): StepperHandle & { stop(): void } {
  let index = options.value;
  let timer: ReturnType<typeof setInterval> | undefined;
  const id = nextId();
  const range = h('input', { id, type: 'range', min: 0, max: options.count() - 1, onInput: () => go(Number(range.value)) });
  const position = h('output', { for: id, class: 'mono' });
  const play = button('Play', () => (timer ? stop() : start()));
  const back = button('Back', () => go(index - 1));
  const next = button('Next step', () => go(index + 1), 'main');

  function draw() {
    const count = options.count();
    range.max = String(count - 1);
    range.value = String(index);
    position.textContent = `${index} / ${count - 1}`;
    back.disabled = index === 0;
    next.disabled = index >= count - 1;
  }
  function go(to: number, keepPlaying = false) {
    if (!keepPlaying) stop();
    index = Math.max(0, Math.min(options.count() - 1, to));
    draw();
    options.onStep(index);
  }
  function stop() {
    clearInterval(timer);
    timer = undefined;
    play.textContent = 'Play';
  }
  function start() {
    if (index >= options.count() - 1) go(0);
    play.textContent = 'Pause';
    timer = setInterval(() => {
      go(index + 1, true);
      if (index >= options.count() - 1) stop();
    }, options.interval ?? 900);
  }
  draw();
  return {
    el: h('div', { class: 'stepper' }, back, next, play, h('label', { for: id }, options.label), range, position),
    set(to) {
      index = Math.max(0, Math.min(options.count() - 1, to));
      draw();
    },
    stop,
  };
}

/** Key points worth remembering, at the end of each lab. */
export function remember(...points: Child[]): HTMLElement {
  return h('section', { class: 'part remember' }, h('h2', {}, 'Worth remembering'), h('ul', {}, points.map((p) => h('li', {}, p))));
}

export { append, fill, h };
