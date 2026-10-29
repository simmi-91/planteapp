// Lager PWA-ikonene i public/ fra public/icon.svg. Kjør på nytt etter endringer i ikonet: pnpm icons
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

const svg = await readFile('public/icon.svg', 'utf8');
const leaf = svg.match(/<path[^>]*\/>/)?.[0];
if (!leaf) throw new Error('Fant ikke <path> i public/icon.svg');

// Maskable: hel bakgrunn uten runde hjørner, og bladet innenfor sikker sone (sirkel på 80 %)
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#21452A"/><g transform="translate(32 32) scale(0.7) translate(-32 -32)">${leaf}</g></svg>`;

const out: [string, string, number][] = [
  ['public/icon-192.png', svg, 192],
  ['public/icon-512.png', svg, 512],
  ['public/icon-maskable-512.png', maskable, 512],
  ['public/apple-touch-icon.png', maskable, 180],
  // Liten monokrom silhuett for statuslinjen på Android (bare alfakanalen brukes)
  ['public/badge-96.png', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${leaf.replace('#D8F0A8', '#FFFFFF')}</svg>`, 96],
];
for (const [file, source, size] of out) {
  await sharp(Buffer.from(source), { density: (72 * size) / 64 }).resize(size, size).png().toFile(file);
  console.log(file);
}
