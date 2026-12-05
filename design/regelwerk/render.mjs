// Renders the mockup PNGs and the concept PDF. PW_ROOT = repository root whose web/ and docs-site/ have node_modules.
//   PW_ROOT=/path/to/todo node design/regelwerk/render.mjs
import { createRequire } from 'node:module';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = process.env.PW_ROOT ?? resolve(here, '../..');
const { chromium } = createRequire(resolve(root, 'web/package.json'))('playwright');
const { Marked } = await import(pathToFileURL(resolve(root, 'docs-site/node_modules/marked/lib/marked.esm.js')).href);

const screens = { list: ['regelliste', 'Regelliste im Projekt „Server-Projekte“', 'Reichen Bereich, Stufe und Kennung, um eine Regel zu finden?'], edit: ['regel-bearbeiten', 'Regel ENV-WURZEL bearbeiten', 'Fehlt beim Bearbeiten ein Feld?'], project: ['projekt-abweichung', 'Projekt „lab-hub“ nach dem Speichern einer Abweichung', 'Ist auf einen Blick klar, was hier nicht gilt und warum?'] };
const sizes = { '390': { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } };
const themes = { hell: 'light', dunkel: 'dark' };

const browser = await chromium.launch();
for (const [screen, [name]] of Object.entries(screens)) {
	for (const [size, viewport] of Object.entries(sizes)) {
		for (const [theme, value] of Object.entries(themes)) {
			const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
			await page.goto(`${pathToFileURL(resolve(here, 'mockups/index.html')).href}?screen=${screen}&theme=${value}`);
			await page.evaluate(() => document.fonts.ready);
			const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
			if (overflow > 0) throw new Error(`${name} ${size}: horizontal overflow ${overflow}px`);
			await page.screenshot({ path: resolve(here, `bilder/${name}-${size}-${theme}.png`), fullPage: true });
			await page.close();
		}
	}
}

const figures = Object.values(screens).map(([name, title, check]) => `<h2 class="break">${title}</h2><p><b>Hier prüfen:</b> ${check}</p>` + Object.keys(themes).map((theme) =>
	`<p>${theme === 'hell' ? 'Hell' : 'Dunkel'}: Desktop und 390 px</p><div class="pair"><img class="d" src="bilder/${name}-desktop-${theme}.png"><img class="m" src="bilder/${name}-390-${theme}.png"></div>`).join('')).join('');
const text = new Marked({ gfm: true }).parse(readFileSync(resolve(here, '../../docs/konzept-regelwerk.md'), 'utf8'));
const css = `body{font:9.5pt/1.4 -apple-system,Helvetica,sans-serif;color:#111;margin:0}h1{font-size:17pt}h2{font-size:12.5pt;margin-top:14px}table{border-collapse:collapse;width:100%;font-size:8.5pt}td,th{border:1px solid #ccc;padding:3px 5px;text-align:left;vertical-align:top}pre{background:#f4f4f5;padding:8px;font-size:7.5pt;white-space:pre-wrap}code{font-size:.92em;overflow-wrap:anywhere}.break{break-before:page}.pair{display:flex;gap:10px;align-items:flex-start;break-inside:avoid}.pair img{border:1px solid #bbb}.d{width:70%}.m{width:24%}`;
const html = resolve(here, '.konzept.html');
writeFileSync(html, `<!doctype html><html lang="de"><meta charset="utf-8"><style>${css}</style>${text}${figures}</html>`);
const page = await browser.newPage();
await page.goto(pathToFileURL(html).href, { waitUntil: 'load' });
await page.pdf({ path: resolve(here, 'konzept-regelwerk.pdf'), format: 'A4', printBackground: true, margin: { top: '14mm', bottom: '14mm', left: '14mm', right: '14mm' } });
await browser.close();
rmSync(html);
