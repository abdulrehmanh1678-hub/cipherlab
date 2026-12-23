import { h, s, type Child } from './dom.ts';
import { table } from './components.ts';

/** The numbers behind a chart, one click away. */
function numbers(head: string[], rows: string[][]): HTMLElement {
  return h('details', { class: 'numbers' }, h('summary', {}, 'Show the numbers'), table(head, rows.map((cells) => ({ cells }))));
}

export interface Column {
  label: string;
  value: number;
  /** Tooltip text. */
  tip: string;
  mark?: boolean;
}

/** One series of columns from a shared baseline. The marked column carries its value. */
export function columns(options: {
  title: string;
  data: Column[];
  format: (value: number) => string;
  head: [string, string];
  reference?: { value: number; label: string };
  onPick?: (index: number) => void;
}): HTMLElement {
  const top = Math.max(...options.data.map((d) => d.value), options.reference?.value ?? 0) * 1.12 || 1;
  const height = (value: number) => `${(100 * value) / top}%`;
  return h(
    'figure',
    { class: 'chart' },
    h('figcaption', {}, options.title),
    options.reference ? h('div', { class: 'legend' }, h('span', { class: 'dashes' }, options.reference.label)) : null,
    h(
      'div',
      { class: 'plot' },
      options.reference
        ? h('div', { class: 'reference', style: { bottom: height(options.reference.value) } })
        : null,
      options.data.map((d, i) => {
        const inside: Child[] = [
          h('span', { class: 'bar', style: { height: height(d.value) } }, d.mark ? h('b', {}, options.format(d.value)) : null),
          h('span', { class: 'tip', 'aria-hidden': 'true' }, d.tip),
        ];
        return options.onPick
          ? h('button', { type: 'button', class: `slot ${d.mark ? 'mark' : ''}`, 'aria-label': d.tip, onClick: () => options.onPick?.(i) }, inside)
          : h('div', { class: `slot ${d.mark ? 'mark' : ''}`, role: 'img', 'aria-label': d.tip }, inside);
      }),
    ),
    h('div', { class: 'axis mono', 'aria-hidden': 'true' }, options.data.map((d) => h('span', {}, d.label))),
    numbers(options.head, options.data.map((d) => [d.label, options.format(d.value)])),
  );
}

/** Two series side by side: ciphertext letters next to the English letters they may stand for. */
export function pairedColumns(options: {
  title: string;
  names: [string, string];
  data: { labels: [string, string]; values: [number, number] }[];
}): HTMLElement {
  const top = Math.max(...options.data.flatMap((d) => d.values)) * 1.08 || 1;
  const percent = (v: number) => `${(100 * v).toFixed(1)}%`;
  return h(
    'figure',
    { class: 'chart paired' },
    h('figcaption', {}, options.title),
    h('div', { class: 'legend' }, h('span', { class: 'swatch cipher' }, options.names[0]), h('span', { class: 'swatch plain' }, options.names[1])),
    h(
      'div',
      { class: 'plot' },
      options.data.map((d) => {
        const tip = `${options.names[0]} ${d.labels[0]}: ${percent(d.values[0])}. ${options.names[1]} ${d.labels[1]}: ${percent(d.values[1])}`;
        return h(
          'div',
          { class: 'slot', role: 'img', 'aria-label': tip },
          h('span', { class: 'bar cipher', style: { height: `${(100 * d.values[0]) / top}%` } }),
          h('span', { class: 'bar plain', style: { height: `${(100 * d.values[1]) / top}%` } }),
          h('span', { class: 'tip', 'aria-hidden': 'true' }, tip),
        );
      }),
    ),
    h('div', { class: 'axis mono', 'aria-hidden': 'true' }, options.data.map((d) => h('span', {}, h('i', { class: 'c' }, d.labels[0]), h('i', { class: 'p' }, d.labels[1])))),
    numbers(
      [options.names[0], 'Share', options.names[1], 'Share'],
      options.data.map((d) => [d.labels[0], percent(d.values[0]), d.labels[1], percent(d.values[1])]),
    ),
  );
}

/** One line over numbered steps, with a dashed target and a dot on the current step. */
export function line(options: {
  title: string;
  values: number[];
  max: number;
  target: { value: number; label: string };
  xLabel: string;
  unit: string;
  current?: number;
  onPick?: (index: number) => void;
}): HTMLElement {
  const [W, H, L, B, T, R] = [640, 220, 48, 28, 14, 12];
  const last = Math.max(1, options.values.length - 1);
  const x = (i: number) => L + ((W - L - R) * i) / last;
  const y = (v: number) => H - B - ((H - B - T) * v) / options.max;
  const ticks = [0, options.max / 2, options.max];
  const cross = s('line', { class: 'cross', y1: T, y2: H - B, x1: -9, x2: -9 });
  const readout = h('p', { class: 'readout mono', 'aria-live': 'off' });
  const describe = (i: number) => `${options.xLabel} ${i}: ${options.values[i]} ${options.unit}`;
  readout.textContent = describe(options.current ?? last);
  const at = (event: PointerEvent) => {
    const box = svg.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * W;
    return Math.max(0, Math.min(last, Math.round(((px - L) / (W - L - R)) * last)));
  };
  const svg = s(
    'svg',
    {
      viewBox: `0 0 ${W} ${H}`,
      role: 'img',
      'aria-label': `${options.title}. Starts at ${options.values[0]} and ends at ${options.values.at(-1)} ${options.unit}.`,
      onPointermove: (event: PointerEvent) => {
        const i = at(event);
        cross.setAttribute('x1', String(x(i)));
        cross.setAttribute('x2', String(x(i)));
        readout.textContent = describe(i);
      },
      onPointerleave: () => {
        cross.setAttribute('x1', '-9');
        cross.setAttribute('x2', '-9');
        readout.textContent = describe(options.current ?? last);
      },
      onClick: (event: PointerEvent) => options.onPick?.(at(event)),
      class: options.onPick ? 'pickable' : '',
    },
    ticks.map((t) => [
      s('line', { class: 'grid', x1: L, x2: W - R, y1: y(t), y2: y(t) }),
      s('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, t),
    ]),
    s('line', { class: 'target', x1: L, x2: W - R, y1: y(options.target.value), y2: y(options.target.value) }),
    s('polyline', { class: 'path', points: options.values.map((v, i) => `${x(i)},${y(v)}`).join(' ') }),
    cross,
    options.current !== undefined
      ? s('circle', { class: 'dot', r: 6, cx: x(options.current), cy: y(options.values[options.current] ?? 0) })
      : null,
    s('text', { x: L, y: H - 8 }, `${options.xLabel} 0`),
    s('text', { x: W - R, y: H - 8, 'text-anchor': 'end' }, `${options.xLabel} ${last}`),
  );
  return h(
    'figure',
    { class: 'chart' },
    h('figcaption', {}, options.title),
    h('div', { class: 'legend' }, h('span', { class: 'dashes' }, options.target.label)),
    svg,
    readout,
    numbers([options.xLabel, options.unit], options.values.map((v, i) => [String(i), String(v)])),
  );
}
