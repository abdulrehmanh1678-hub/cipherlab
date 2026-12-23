import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** The built page may only load its own files. Left out in development, where Vite injects inline code. */
const contentPolicy: Plugin = {
  name: 'content-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'",
      },
      injectTo: 'head-prepend',
    },
  ],
};

export default defineConfig({
  // Relative paths, so the build works at /cipherlab/ on GitHub Pages and anywhere else.
  base: './',
  plugins: [contentPolicy],
  build: { target: 'es2022', assetsInlineLimit: 0 },
  test: {
    include: ['tests/**/*.test.ts'],
    coverage: {
      include: ['src/crypto/**', 'src/analysis/**', 'src/practice/**'],
      reporter: ['text', 'text-summary'],
      thresholds: { lines: 95, functions: 95, branches: 88 },
    },
  },
});
