// Builds the PDFs of the permission concept from the HTML parts in ./teile.
//   node design/berechtigungskonzept/render.mjs plaetze   -> kapitel-plaetze.pdf (part review, card EF38C247)
//   node design/berechtigungskonzept/render.mjs lino      -> kapitel-lino.pdf (short version for Lino, kurz/lino.html)
//   node design/berechtigungskonzept/render.mjs           -> konzept.pdf (all parts in file name order)
// Needs Playwright with Chromium; PW_ROOT points to a folder whose node_modules has it (default: ../../web).
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(resolve(process.env.PW_ROOT ?? resolve(here, '../../web'), 'package.json'));
const { chromium } = require('playwright');

const only = process.argv[2];
// 'lino' is the short version for Lino (kurz/lino.html, at most 10 pages) -> kapitel-lino.pdf
const short = only === 'lino';
const parts = readdirSync(resolve(here, 'teile')).filter((f) => f.endsWith('.html')).sort();
const chosen = short ? ['lino'] : only ? parts.filter((f) => f.includes(only)) : parts;
if (chosen.length === 0) throw new Error(`no part matches "${only}"`);
const title = short ? 'Todolino · Berechtigungen, Kurzfassung für Lino' : only === 'plaetze' ? 'Todolino · Wer sieht die Plätze?' : only === 'verbindungen' ? 'Todolino · Verbindungen durch das Brain verwalten' : 'Todolino · Konzept Berechtigungen und Sichtbarkeit';
const body = short ? readFileSync(resolve(here, 'kurz', 'lino.html'), 'utf8') : chosen.map((f) => readFileSync(resolve(here, 'teile', f), 'utf8')).join('\n');
const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${title}</title><link rel="stylesheet" href="konzept.css"></head><body>${body}</body></html>`;
const htmlFile = resolve(here, only ? `.kapitel-${only}.html` : '.konzept.html');
writeFileSync(htmlFile, html);

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(pathToFileURL(htmlFile).href, { waitUntil: 'load' });
const broken = await page.evaluate(() => [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.getAttribute('src')));
if (broken.length) { await browser.close(); throw new Error(`missing images: ${broken.join(', ')}`); }
const out = resolve(here, only ? `kapitel-${only}.pdf` : 'konzept.pdf');
await page.pdf({
	path: out, format: 'A4', printBackground: true, displayHeaderFooter: true,
	headerTemplate: '<span></span>',
	footerTemplate: `<div style="font: 7.5pt -apple-system, Helvetica, sans-serif; color: #666; width: 100%; padding: 0 17mm; display: flex; justify-content: space-between;"><span>${title} · Stand ${only === 'verbindungen' ? '4.12.2026' : '3.12.2026'} · Karte C10D41E1</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`
});
await browser.close();
console.log(out);
