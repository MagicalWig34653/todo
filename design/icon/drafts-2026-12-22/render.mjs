// Renders the comparison sheets (sheet-dark.png, sheet-light.png) and one SVG per variant and mode.
// Run: SHARP_MODULE=/opt/homebrew/lib/node_modules/sharp node design/icon/drafts-2026-12-22/render.mjs
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { ACCENTS, B2, VARIANTS, iconBody } from './marks.mjs';

const sharp = createRequire(import.meta.url)(process.env.SHARP_MODULE ?? 'sharp');
const here = (name) => fileURLToPath(new URL(name, import.meta.url));

const PAGE = {
  dark: { page: '#1B1B1E', card: '#242427', text: '#F5F4F0', muted: '#A9A7A1' },
  light: { page: '#FFFFFF', card: '#F6F5F1', text: '#1A1A1C', muted: '#5E5C57' },
};
const WIDTH = 760;
const HEADER = 126;
const ROW = 396;
const SCALE = 2;

const svg = (box, size, body, x = 0, y = 0) =>
  `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 ${box} ${box}">${body}</svg>`;
const text = (x, y, value, size, color, extra = '') =>
  `<text x="${x}" y="${y}" font-family="Helvetica Neue, Helvetica, Arial" font-size="${size}" fill="${color}" ${extra}>${value}</text>`;

const SHEETS = [
  { file: 'sheet', variants: VARIANTS, title: 'Todolino-Logo', question: 'Hier prüfen: Welcher Haken gefällt dir, und erkennst du ihn auch klein?' },
  {
    file: 'sheet-b2',
    variants: [VARIANTS.find((v) => v.id === 'b'), B2],
    title: 'B mit zweiter Reihe',
    question: 'Hier prüfen: Ist B2 mit der zweiten Punktreihe so, wie du es meinst?',
  },
];

for (const sheet of SHEETS) for (const mode of ['dark', 'light']) {
  const c = PAGE[mode];
  const height = HEADER + ROW * sheet.variants.length + 8;
  const overlays = [];
  let body = `<rect width="${WIDTH}" height="${height}" fill="${c.page}"/>`;
  body += text(32, 48, `${sheet.title} · ${mode === 'dark' ? 'dunkel' : 'hell'}`, 30, c.text, 'font-weight="700"');
  body += text(32, 80, sheet.question, 18, c.text);
  body += text(32, 108, 'Orange steht für die Akzentfarbe, die man selbst wählen kann.', 16, c.muted);

  for (const [i, v] of sheet.variants.entries()) {
    const top = HEADER + i * ROW;
    const letter = v.id.toUpperCase();
    body += `<rect x="16" y="${top}" width="${WIDTH - 32}" height="${ROW - 14}" rx="18" fill="${c.card}"/>`;
    body += text(36, top + 40, `${letter} · ${v.name}`, 24, c.text, 'font-weight="700"');
    body += text(36, top + 66, v.note, 16, c.muted);

    body += svg(100, 200, iconBody(v.large, 100, mode), 36, top + 86);
    body += text(36, top + 310, 'App-Symbol', 14, c.muted);

    body += svg(100, 60, iconBody(v.large, 100, mode), 268, top + 86);
    body += text(268, top + 168, 'Startbildschirm klein', 14, c.muted);

    // Browser tab with the redrawn 16 px favicon at its real size.
    body += `<rect x="432" y="${top + 100}" width="220" height="34" rx="10" fill="${c.page}"/>`;
    body += svg(16, 16, iconBody(v.small, 16, mode), 444, top + 109);
    body += text(468, top + 122, 'Todolino', 14, c.text);
    body += text(628, top + 122, '×', 16, c.muted);
    body += text(432, top + 168, 'Browser-Tab (echte Größe)', 14, c.muted);
    overlays.push({ mark: v.small, left: 662, top: top + 86 });
    body += text(662, top + 168, 'vergrößert', 14, c.muted);

    ACCENTS.forEach((accent, n) => {
      const x = 268 + n * 100;
      body += svg(100, 84, iconBody(v.large, 100, mode, accent), x, top + 200);
      body += text(x, top + 310, accent.label, 14, c.muted);
    });
    body += text(36, top + 354, `Kleine Größe (vergrößert) mit weniger Punkten: ${v.small.resolution} statt ${v.large.resolution}.`, 14, c.muted);

    writeFileSync(here(`./${v.id}-${mode}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${iconBody(v.large, 100, mode)}</svg>\n`);
    writeFileSync(here(`./${v.id}-small-${mode}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${iconBody(v.small, 16, mode)}</svg>\n`);
  }

  const page = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH * SCALE}" height="${height * SCALE}" viewBox="0 0 ${WIDTH} ${height}">${body}</svg>`;
  // The magnified favicon is the real 16 px raster scaled up without smoothing.
  const composites = await Promise.all(
    overlays.map(async ({ mark, left, top }) => {
      const tiny = await sharp(Buffer.from(svg(16, 16, iconBody(mark, 16, mode)).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))).png().toBuffer();
      const input = await sharp(tiny).resize(64 * SCALE, 64 * SCALE, { kernel: 'nearest' }).png().toBuffer();
      return { input, left: left * SCALE, top: top * SCALE };
    }),
  );
  await sharp(Buffer.from(page)).composite(composites).png().toFile(here(`./${sheet.file}-${mode}.png`));
}
