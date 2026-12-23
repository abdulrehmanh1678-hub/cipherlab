// Opens every lab of the built site in headless Chromium, on a wide and a narrow screen, and fails
// on console errors, sideways scrolling or an empty page. Then takes the README screenshots.
//
//   npm run build
//   npm i --no-save @sparticuz/chromium      (or set CHROME_PATH to a Chrome you already have)
//   npm run screenshots
//
// CHECK=1 skips the README pictures. SHOTS=folder also saves a full-page picture of every lab there.
import { mkdir } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';

const bundled = process.env.CHROME_PATH ? null : (await import('@sparticuz/chromium')).default;
const server = await preview({ preview: { port: 4179, strictPort: true } });
const base = 'http://localhost:4179/';
const executablePath = process.env.CHROME_PATH ?? (await bundled.executablePath());
const launch = () => puppeteer.launch({ headless: true, args: bundled ? bundled.args : [], executablePath });

const LABS = ['', 'caesar', 'substitution', 'vigenere', 'playfair', 'transposition', 'one-time-pad', 'aes', 'modes', 'rsa', 'diffie-hellman', 'hashing', 'practice'];
const problems = [];
const folder = 'docs';
if (process.env.SHOTS) await mkdir(process.env.SHOTS, { recursive: true });

async function open(browser, hash, { width = 1280, height = 860, theme = 'light', scale = 1 } = {}) {
  const page = await browser.newPage();
  page.on('console', (message) => ['error', 'warn'].includes(message.type()) && problems.push(`${hash}: ${message.text()}`));
  page.on('pageerror', (error) => problems.push(`${hash}: ${error.message}`));
  await page.setViewport({ width, height, deviceScaleFactor: scale });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
  await page.goto(`${base}#/${hash}`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return page;
}

// One browser per width, side by side. Chrome pauses drawing in background tabs, so they can't share one.
async function visitAll(width) {
  const browser = await launch();
  for (const lab of LABS) {
    const page = await open(browser, lab, { width });
    const found = await page.evaluate(() => ({
      wide: document.documentElement.scrollWidth - innerWidth,
      culprits: [...document.querySelectorAll('main *')]
        .filter((el) => el.getBoundingClientRect().right > innerWidth + 1 && !el.closest('.scroll, .tip'))
        .slice(0, 3)
        .map((el) => el.outerHTML.slice(0, 90)),
      heading: document.querySelector('main h1')?.textContent,
    }));
    if (found.wide > 0) problems.push(`${lab || 'home'} at ${width}px scrolls sideways by ${found.wide}px: ${found.culprits.join(' | ')}`);
    if (!found.heading) problems.push(`${lab || 'home'} is empty`);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/all-${lab || 'home'}-${width}.png`, fullPage: true });
    await page.close();
  }
  await browser.close();
}
await Promise.all([1280, 768, 360].map(visitAll));

if (!process.env.CHECK) {
  const browser = await launch();
  const shot = async (name, hash, options = {}, act) => {
    const page = await open(browser, hash, { scale: 1.5, ...options });
    await act?.(page);
    await page.screenshot({ path: `${folder}/${name}.png` });
    await page.close();
  };
  const scrollTo = (selector) => (page) => page.evaluate((s) => document.querySelector(s)?.closest('.part')?.scrollIntoView(), selector);
  await shot('home', '');
  await shot('aes', 'aes?step=4&byte=5', {}, scrollTo('.stage'));
  await shot('modes', 'modes');
  await shot('substitution', 'substitution', {}, async (page) => {
    await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Solve it')).click());
    await page.waitForFunction(() => document.body.textContent.includes('Solved after'), { timeout: 60_000 });
    await page.evaluate(() => document.querySelector('.guess-grid').previousElementSibling.scrollIntoView());
  });
  await shot('rsa-dark', 'rsa', { theme: 'dark' });
  await browser.close();
}

await server.close();
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`All ${LABS.length} pages are clean at three widths.`);
process.exit(0);
