/** Small greyscale pictures drawn from shapes, one byte per pixel, for showing what encryption hides. */
import { h } from './dom.ts';
import { bytes, type Bytes } from '../crypto/bytes.ts';

export const WIDTH = 192;
export const HEIGHT = 128;

function draw(pixel: (x: number, y: number) => number): Bytes {
  return bytes(Array.from({ length: WIDTH * HEIGHT }, (_, i) => pixel(i % WIDTH, Math.floor(i / WIDTH))));
}

/** A lighthouse on a rock, with its beam, a moon and the sea. */
export const lighthouse = (): Bytes =>
  draw((x, y) => {
    if (y > 108) return y % 6 < 2 ? 0x60 : 0x50;
    if ((x - 70) ** 2 / 46 ** 2 + (y - 112) ** 2 / 14 ** 2 < 1) return 0x20;
    const half = 9 + (y - 36) * 0.1;
    if (y >= 36 && y <= 100 && Math.abs(x - 70) < half) return Math.floor((y - 36) / 11) % 2 ? 0xf8 : 0x18;
    if (y >= 32 && y < 36 && Math.abs(x - 70) < 15) return 0x10;
    if (y >= 20 && y < 32 && Math.abs(x - 70) < 7) return 0xff;
    if (y >= 12 && y < 20 && Math.abs(x - 70) < y - 10) return 0x10;
    if (x > 77 && Math.abs(y - 26 - (x - 77) * 0.06) < 3 + (x - 77) * 0.14) return 0xe0;
    if ((x - 26) ** 2 + (y - 26) ** 2 < 144) return 0xf0;
    return 0x90;
  });

/** A door key. */
export const doorKey = (): Bytes =>
  draw((x, y) => {
    const ring = Math.hypot(x - 52, y - 64);
    if (ring < 34 && ring > 17) return 0x20;
    if (x > 80 && x < 166 && Math.abs(y - 64) < 7) return 0x20;
    if (y >= 64 && y < 90 && ((x > 134 && x < 144) || (x > 152 && x < 166))) return 0x20;
    return 0xe0;
  });

/** Shows bytes as grey pixels. */
export function picture(data: Uint8Array, label: string): HTMLElement {
  const canvas = h('canvas', { width: WIDTH, height: HEIGHT, role: 'img', 'aria-label': label });
  const context = canvas.getContext('2d');
  if (context) {
    const image = context.createImageData(WIDTH, HEIGHT);
    for (let i = 0; i < WIDTH * HEIGHT; i++) {
      const grey = data[i] ?? 0;
      image.data.set([grey, grey, grey, 255], i * 4);
    }
    context.putImageData(image, 0, 0);
  }
  return h('figure', { class: 'picture' }, canvas, h('figcaption', {}, label));
}
